/* CRITICAL COUNT 共有到達回数カウンター */
// SupabaseのProject URLと公開用キーを入力（秘密鍵は絶対に入れない）。
const CC_SUPABASE_URL = 'https://gjvhuhtfqhcfjquvhgay.supabase.co';
const CC_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_k5WpenzkogmDEsRtbfKwIg_W4GMKBXX';
const CCCounter = (() => {
  const labels = {attempt:'今までに挑戦した人数',clear:'空間から脱出できた人数',all:'再度空間から脱出できた人数'};
  const prefix = 'criticalcount:counter:pending:';
  const pending = new Map();
  let chain = Promise.resolve(), visible = null;
  const configured = () => /^https:\/\/[^/]+\.supabase\.co\/?$/.test(CC_SUPABASE_URL) && /^sb_publishable_/.test(CC_SUPABASE_PUBLISHABLE_KEY);
  function newRunId(){
    if(globalThis.crypto?.randomUUID) return crypto.randomUUID();
    if(!globalThis.crypto?.getRandomValues) return null;
    const b=crypto.getRandomValues(new Uint8Array(16)); b[6]=(b[6]&15)|64;b[8]=(b[8]&63)|128;
    const h=Array.from(b,v=>v.toString(16).padStart(2,'0')).join('');return `${h.slice(0,8)}-${h.slice(8,12)}-${h.slice(12,16)}-${h.slice(16,20)}-${h.slice(20)}`;
  }
  function enqueue(id,kind){pending.set(id,kind);try{localStorage.setItem(prefix+id,kind);}catch(e){}}
  function restore(){try{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k?.startsWith(prefix)){const kind=localStorage.getItem(k);if(Object.hasOwn(labels,kind))pending.set(k.slice(prefix.length),kind);}}}catch(e){}}
  async function rpc(name,body){
    if(!configured())throw new Error('not configured');
    const controller=new AbortController();const timeout=setTimeout(()=>controller.abort(),8000);
    try{const response=await fetch(CC_SUPABASE_URL.replace(/\/$/,'')+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:CC_SUPABASE_PUBLISHABLE_KEY,'Content-Type':'application/json'},body:JSON.stringify(body),signal:controller.signal,keepalive:true,cache:'no-store'});
      if(!response.ok)throw new Error('HTTP '+response.status);return await response.json();
    }finally{clearTimeout(timeout);}
  }
  function serial(task){const next=chain.then(task,task);chain=next.catch(()=>{});return next;}
  async function flush(){restore();for(const [id,kind] of pending){await rpc('cc_record_result',{p_run_id:id,p_kind:kind});pending.delete(id);try{localStorage.removeItem(prefix+id);}catch(e){}}}
  function record(kind,id){
    const category=Object.hasOwn(labels,kind)?kind:null;
    if(!category||!id||!configured())return Promise.resolve(false);
    enqueue(id,category);return serial(flush).then(()=>true,()=>false);
  }
  function mount(parent,kind,renderSegments,recording){
    if(!parent||!Object.hasOwn(labels,kind))return;
    const box=document.createElement('section');box.className='ccCounter';box.setAttribute('aria-label',labels[kind]);
    box.innerHTML=`<h3>${labels[kind]}</h3><div class="ccCounterRow"><div class="ccCounterPanel" aria-live="polite">${renderSegments('----')}</div><span class="ccCounterUnit">人</span></div><p class="ccCounterStatus" role="status"></p>`;
    parent.append(box);visible={box,kind,renderSegments};update(visible,recording);
  }
  async function update(view,recording){
    const {box,kind,renderSegments}=view;const panel=box.querySelector('.ccCounterPanel'),status=box.querySelector('.ccCounterStatus');
    if(!configured()){status.textContent='集計サービス未設定';return;}
    status.textContent='集計中…';
    try{if(recording)await recording;const result=await serial(async()=>{await flush();return rpc('cc_get_counts',{});});
      const value=String(result?.[kind]??'');if(!/^\d+$/.test(value))throw new Error('invalid count');
      if(!box.isConnected)return;panel.innerHTML=renderSegments(value.padStart(4,'0'));status.textContent='';
    }catch(e){if(!box.isConnected)return;panel.innerHTML=renderSegments('----');status.textContent='集計を取得できません（通信状況をご確認ください）';}
  }
  function refreshVisible(){if(visible?.box.isConnected)update(visible);else if(configured())serial(flush).catch(()=>{});}
  window.addEventListener('online',refreshVisible);
  return {newRunId,record,mount,refreshVisible};
})();
