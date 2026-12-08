/**
 * OpenClinic Automation — independent Google Apps Script demo
 * Copyright (c) 2026 OpenClinic Automation contributors
 * Licensed under the MIT License. See LICENSE.
 *
 * Demo only. Uses synthetic records. Not a production EHR.
 */
const OC = {
  TITLE: 'OpenClinic Automation',
  TZ: 'Asia/Kolkata',
  SHEETS: {
    Patients: ['patientId','createdAt','fullName','phone','email','dob','branchId','consentToContact','status'],
    Appointments: ['appointmentId','createdAt','patientId','patientName','phone','doctorId','branchId','startAt','endAt','service','status','calendarEventId'],
    Doctors: ['doctorId','name','specialty','branchId','active'],
    Branches: ['branchId','name','address','active'],
    Inventory: ['itemId','name','category','branchId','quantity','reorderLevel','unit','updatedAt'],
    FollowUps: ['followUpId','patientId','patientName','phone','dueAt','reason','status','branchId']
  },
  STATUSES: ['BOOKED','ARRIVED','COMPLETED','CANCELLED','NO_SHOW']
};

function doGet() {
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle(OC.TITLE)
    .addMetaTag('viewport','width=device-width, initial-scale=1');
}

/** Run once as the clinic/demo workspace owner. Creates Sheets and Calendar. */
function setupWorkspace() {
  const props = PropertiesService.getScriptProperties();
  let ssId = props.getProperty('OC_SPREADSHEET_ID');
  let ss = ssId ? SpreadsheetApp.openById(ssId) : SpreadsheetApp.create('OpenClinic Automation Demo Data');
  if (!ssId) props.setProperty('OC_SPREADSHEET_ID', ss.getId());

  Object.keys(OC.SHEETS).forEach(name => ensureSheet_(ss, name, OC.SHEETS[name]));
  let calendarId = props.getProperty('OC_CALENDAR_ID');
  if (!calendarId) {
    const cal = CalendarApp.createCalendar('OpenClinic Demo Appointments', {timeZone: OC.TZ});
    calendarId = cal.getId();
    props.setProperty('OC_CALENDAR_ID', calendarId);
  }
  seedDemoData_();
  return {spreadsheetUrl:ss.getUrl(), calendarId:calendarId, message:'Workspace created and demo data seeded.'};
}

function getDashboardData() {
  return {
    counts: {
      patients: rows_('Patients').length,
      upcoming: rows_('Appointments').filter(r => r.status === 'BOOKED' && new Date(r.startAt) >= new Date()).length,
      doctors: rows_('Doctors').filter(r => r.active === true || r.active === 'TRUE').length,
      lowStock: rows_('Inventory').filter(r => Number(r.quantity) <= Number(r.reorderLevel)).length
    },
    appointments: rows_('Appointments').filter(r => r.status !== 'CANCELLED')
      .sort((a,b) => new Date(a.startAt)-new Date(b.startAt)).slice(0,12),
    lowStock: rows_('Inventory').filter(r => Number(r.quantity) <= Number(r.reorderLevel)),
    branches: rows_('Branches')
  };
}

function listPatients(query) {
  const q = String(query || '').trim().toLowerCase();
  return rows_('Patients').filter(p => !q ||
    String(p.fullName).toLowerCase().includes(q) ||
    String(p.phone).replace(/\D/g,'').includes(q.replace(/\D/g,'')))
    .slice(0,100);
}

function createPatient(data) {
  requireFields_(data, ['fullName','phone','branchId']);
  const phone = String(data.phone).replace(/[^\d+]/g,'');
  if (phone.length < 8 || phone.length > 16) throw new Error('Enter a valid phone number.');
  const branch = rows_('Branches').find(b => b.branchId === data.branchId && truthy_(b.active));
  if (!branch) throw new Error('Select an active branch.');
  const patientId = id_('PAT');
  append_('Patients', [patientId,new Date(),safe_(data.fullName,100),phone,safe_(data.email,120),
    safe_(data.dob,20),data.branchId,data.consentToContact === true,'ACTIVE']);
  return {patientId:patientId};
}

function listDoctors(branchId) {
  return rows_('Doctors').filter(d => truthy_(d.active) && (!branchId || d.branchId === branchId));
}

function createAppointment(data) {
  requireFields_(data, ['patientId','doctorId','branchId','startAt','service']);
  const patient = rows_('Patients').find(p => p.patientId === data.patientId);
  if (!patient) throw new Error('Patient not found.');
  const doctor = rows_('Doctors').find(d => d.doctorId === data.doctorId && d.branchId === data.branchId && truthy_(d.active));
  if (!doctor) throw new Error('Doctor is not active at the selected branch.');
  const start = new Date(data.startAt);
  if (isNaN(start.getTime())) throw new Error('Invalid appointment date/time.');
  if (start.getTime() < Date.now() + 2*60*60*1000) throw new Error('Please book at least 2 hours in advance.');
  const duration = Number(data.durationMinutes || 30);
  if (![30,60].includes(duration)) throw new Error('Duration must be 30 or 60 minutes.');
  const end = new Date(start.getTime()+duration*60000);
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const clashes = rows_('Appointments').filter(a => a.status === 'BOOKED' &&
      (a.doctorId === data.doctorId || a.branchId === data.branchId) &&
      new Date(a.startAt) < end && new Date(a.endAt) > start);
    if (clashes.length) throw new Error('The doctor or branch has a conflicting appointment.');
    const cal = calendar_();
    const events = cal.getEvents(start,end);
    if (events.length) throw new Error('Calendar conflict detected. Choose another slot.');
    const event = cal.createEvent('OpenClinic appointment — '+patient.fullName,start,end,{
      description:'Demo appointment '+patient.patientId+' | '+safe_(data.service,100)
    });
    const appointmentId = id_('APT');
    append_('Appointments',[appointmentId,new Date(),patient.patientId,patient.fullName,patient.phone,
      doctor.doctorId,data.branchId,start,end,safe_(data.service,100),'BOOKED',event.getId()]);
    return {appointmentId:appointmentId,status:'BOOKED'};
  } finally { lock.releaseLock(); }
}

function setAppointmentStatus(appointmentId,status) {
  if (OC.STATUSES.indexOf(status) < 0) throw new Error('Invalid appointment status.');
  const sh = sheet_('Appointments'), values = sh.getDataRange().getValues();
  for (let i=1;i<values.length;i++) {
    if (values[i][0] === appointmentId) {
      sh.getRange(i+1,11).setValue(status);
      if (status === 'CANCELLED' && values[i][11]) {
        try { const ev=calendar_().getEventById(values[i][11]); if(ev) ev.deleteEvent(); } catch(e) {}
      }
      return {appointmentId:appointmentId,status:status};
    }
  }
  throw new Error('Appointment not found.');
}

function listInventory() { return rows_('Inventory'); }

function updateInventory(input, delta) {
  // The web UI sends [itemId, delta]; Apps Script callers may pass two arguments.
  const itemId = Array.isArray(input) ? input[0] : input;
  if (Array.isArray(input)) delta = input[1];
  const sh=sheet_('Inventory'), values=sh.getDataRange().getValues();
  for(let i=1;i<values.length;i++) if(values[i][0]===itemId) {
    const next=Number(values[i][4])+Number(delta);
    if (!Number.isFinite(next) || next<0) throw new Error('Stock cannot be negative.');
    sh.getRange(i+1,5).setValue(next);
    sh.getRange(i+1,8).setValue(new Date());
    return {itemId:itemId,quantity:next};
  }
  throw new Error('Inventory item not found.');
}

function createFollowUp(data) {
  requireFields_(data,['patientId','dueAt','reason']);
  const p=rows_('Patients').find(x=>x.patientId===data.patientId);
  if(!p) throw new Error('Patient not found.');
  const due=new Date(data.dueAt);
  if(isNaN(due.getTime())) throw new Error('Invalid follow-up date.');
  const fid=id_('FUP');
  append_('FollowUps',[fid,p.patientId,p.fullName,p.phone,due,safe_(data.reason,160),'PENDING',p.branchId]);
  return {followUpId:fid};
}

function listFollowUps() {
  return rows_('FollowUps').filter(f=>f.status==='PENDING')
    .sort((a,b)=>new Date(a.dueAt)-new Date(b.dueAt)).slice(0,100);
}

function markFollowUpDone(followUpId) {
  const sh=sheet_('FollowUps'), v=sh.getDataRange().getValues();
  for(let i=1;i<v.length;i++) if(v[i][0]===followUpId) {
    sh.getRange(i+1,7).setValue('DONE'); return {followUpId:followUpId,status:'DONE'};
  }
  throw new Error('Follow-up not found.');
}

function seedDemoData_() {
  const branches=rows_('Branches');
  if(!branches.length) {
    append_('Branches',['BR-DEL-01',new Date(),'']); // placeholder row removed below
    const sh=sheet_('Branches'); sh.deleteRow(2);
    append_('Branches',['BR-DEL-01','Demo Central Clinic','Demo address, New Delhi, India',true]);
    append_('Branches',['BR-DEL-02','Demo North Clinic','Demo address, New Delhi, India',true]);
  }
  if(!rows_('Doctors').length) {
    append_('Doctors',['DOC-001','Dr. Asha Mehta','General Dentistry','BR-DEL-01',true]);
    append_('Doctors',['DOC-002','Dr. Kabir Rao','Orthodontics','BR-DEL-01',true]);
    append_('Doctors',['DOC-003','Dr. Mira Sen','General Dentistry','BR-DEL-02',true]);
  }
  if(!rows_('Patients').length) {
    append_('Patients',['PAT-DEMO-001',new Date(),'Alex Demo','9000000001','alex@example.test','1990-01-01','BR-DEL-01',true,'ACTIVE']);
    append_('Patients',['PAT-DEMO-002',new Date(),'Sam Sample','9000000002','sam@example.test','1988-05-12','BR-DEL-02',false,'ACTIVE']);
  }
  if(!rows_('Inventory').length) {
    append_('Inventory',['INV-001','Disposable gloves','Consumable','BR-DEL-01',12,20,'boxes',new Date()]);
    append_('Inventory',['INV-002','Dental bibs','Consumable','BR-DEL-01',65,25,'packs',new Date()]);
    append_('Inventory',['INV-003','Surface disinfectant','Consumable','BR-DEL-02',4,8,'bottles',new Date()]);
  }
}

function ensureSheet_(ss,name,headers) {
  let sh=ss.getSheetByName(name); if(!sh) sh=ss.insertSheet(name);
  if(sh.getLastRow()===0) { sh.appendRow(headers); sh.setFrozenRows(1); sh.getRange(1,1,1,headers.length).setFontWeight('bold'); }
}
function rows_(name) {
  const sh=sheet_(name), values=sh.getDataRange().getValues();
  if(values.length<2) return [];
  const headers=values[0];
  return values.slice(1).filter(r=>r.some(c=>c!=='' && c!==null)).map(r=>{
    const o={}; headers.forEach((h,i)=>o[h]=r[i] instanceof Date ? r[i].toISOString() : r[i]); return o;
  });
}
function append_(name,row) { sheet_(name).appendRow(row); }
function sheet_(name) {
  const id=PropertiesService.getScriptProperties().getProperty('OC_SPREADSHEET_ID');
  if(!id) throw new Error('Run setupWorkspace() first.');
  const sh=SpreadsheetApp.openById(id).getSheetByName(name);
  if(!sh) throw new Error('Missing sheet '+name); return sh;
}
function calendar_() {
  const id=PropertiesService.getScriptProperties().getProperty('OC_CALENDAR_ID');
  const c=id && CalendarApp.getCalendarById(id); if(!c) throw new Error('Demo calendar unavailable. Run setupWorkspace().'); return c;
}
function requireFields_(o,keys) { keys.forEach(k=>{if(!o || o[k]===undefined || String(o[k]).trim()==='') throw new Error('Missing required field: '+k);}); }
function safe_(v,max) { return String(v==null?'':v).trim().slice(0,max||250); }
function id_(prefix) { return prefix+'-'+Utilities.getUuid().slice(0,8).toUpperCase(); }
function truthy_(v) { return v===true || String(v).toUpperCase()==='TRUE'; }
