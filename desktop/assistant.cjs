const { randomUUID } = require('node:crypto');
const { requestFor,preview } = require('./calendar-ai.cjs');
const { dateKey } = require('./reminders.cjs');

function createAssistant(store, runner) {
  let enabled=false, job, pending, saving=false;
  function cancel() {
    pending=null;
    job?.abort();
  }
  function disable() {
    enabled=false;
    cancel();
  }
  async function handle(action,mode,value) {
    if (action==='off') { disable(); return {}; }
    if (action==='cancel') { cancel(); return {}; }
    if (!['quick','plan','twil'].includes(mode)) throw Error('Unknown model.');
    if (action==='on') enabled=true;
    if (!enabled) throw Error('Ask Notefurl is off.');
    if (['on','status'].includes(action)) return runner.status(mode);
    if (saving || job) throw Error('Wait for the previous request to finish.');
    if (action==='confirm') {
      const draft=pending;
      pending=null;
      if (!draft || draft.mode!==mode || draft.token!==value || Date.now()>draft.expires ||
          JSON.stringify(store.read())!==draft.snapshot) throw Error('Calendar or preview changed. Ask again.');
      saving=true;
      try {
        await store.save(draft.next,draft.snapshot);
        return {records:store.read(),focus:draft.focus};
      } finally { saving=false; }
    }
    pending=null;
    job=new AbortController();
    const {signal}=job;
    try {
      if (['choose','remove','download'].includes(action)) return await runner.setup(action,mode,signal);
      if (action!=='ask') throw Error('Unknown action.');
      const records=store.read();
      if (!records) throw Error('Save your calendar first.');
      const request=requestFor(value?.question,mode==='twil'?'plan':mode,dateKey(new Date()),value?.selected,records);
      const result=await runner.infer(mode,request,signal);
      signal.throwIfAborted();
      const {next,focus,...display}=preview(records,result,request);
      if (next) {
        const token=randomUUID();
        pending={next,focus,mode,token,snapshot:JSON.stringify(records),expires:Date.now()+300000};
        display.token=token;
      }
      return display;
    } finally { job=null; }
  }
  return {handle,disable};
}
module.exports={createAssistant};
