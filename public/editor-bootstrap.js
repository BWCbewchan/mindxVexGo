(function () {
  // 1. Prevent <svg preserveAspectRatio=""> console errors from VEXcode GO / Blockly icons
  try {
    const origSetAttr = Element.prototype.setAttribute;
    Element.prototype.setAttribute = function (name, value) {
      if (name === 'preserveAspectRatio' && (value === '' || value == null)) {
        return origSetAttr.call(this, name, 'xMidYMid meet');
      }
      return origSetAttr.call(this, name, value);
    };
    const origSetAttrNS = Element.prototype.setAttributeNS;
    Element.prototype.setAttributeNS = function (ns, name, value) {
      if (name === 'preserveAspectRatio' && (value === '' || value == null)) {
        return origSetAttrNS.call(this, ns, name, 'xMidYMid meet');
      }
      return origSetAttrNS.call(this, ns, name, value);
    };
  } catch {}

  // 2. Filter harmless VEXcode GO browser-mode noise & expected offline/BLE-cancel rejections
  try {
    const NOISE_PATTERNS = [
      'Failed to copy project files to working location',
      'User cancelled the requestDevice() chooser',
      'error adding robot config listener',
      'No wheel size for this platform',
      'NoBrainConnectedError',
      'Unrecognized platform. Cannot retrieve text help data',
      'skipping monitor position - no virtical spacing',
      'robomatter: nextTick not available',
      'rmhelpers:'
    ];
    const isNoise = text => NOISE_PATTERNS.some(p => text.includes(p));
    for (const level of ['error', 'warn', 'log']) {
      const orig = console[level].bind(console);
      console[level] = function (...args) {
        const text = args.map(a => (typeof a === 'string' ? a : (a?.message || a?.name || ''))).join(' ');
        if (isNoise(text)) return;
        return orig(...args);
      };
    }
    window.addEventListener('unhandledrejection', function (event) {
      const r = event.reason;
      const text = (r && (r.name || r.message)) ? `${r.name || ''} ${r.message || ''}` : String(r || '');
      if (isNoise(text)) event.preventDefault();
    });
  } catch {}

  const bay=new URLSearchParams(location.search).get('brainBay');
  if(bay&&/^(student|coach[0-9]{1,2}|[0-9]{1,2})$/.test(bay)){
    if(!/^\d+$/.test(bay)){
      document.documentElement.classList.add('shared-go');
      // The shared workspace only edits blocks. Bluetooth belongs to the teacher hardware frame.
      Object.defineProperty(navigator,'bluetooth',{value:undefined});
    }
    const room=new URLSearchParams(location.search).get('room');
    const scope=room&&/^[a-f0-9]{24}$/.test(room)?bay+':'+room:bay;
    for(const name of ['getItem','setItem','removeItem']){
      const original=Storage.prototype[name];
      Storage.prototype[name]=function(key,...args){
        try{return original.call(this,'brain-hub:'+scope+':'+key,...args)}
        catch{return name==='getItem'?null:undefined}
      };
    }
    const ble=navigator.bluetooth;
    if(ble && navigator.locks && /^\d+$/.test(bay)){
      const request=ble.requestDevice.bind(ble);
      let held=null,reusing=false;
      // Re-enter VEX's complete discovery/subscription flow with the locked device.
      window.__bayRadio={
        assigned:()=>!!held,
        async readConfig(){
          const gatt=held?.gatt;
          if(!gatt?.connected)return null;
          const services=await gatt.getPrimaryServices();
          for(const service of services){
            let field;
            try{field=await service.getCharacteristic('6faa5923-9200-49a0-a353-6152c5930ec5')}
            catch(error){if(error.name==='NotFoundError')continue;throw error}
            if(!field.properties.read)return null;
            const data=await field.readValue();
            if(data.byteLength<20||!gatt.connected)return null;
            return [0,5,10,15].map(offset=>Array.from({length:5},(_,i)=>data.getUint8(offset+i)).join('.'));
          }
          return null;
        },
        linked:()=>!!held?.gatt?.connected,
        async resume(open){
          if(!held||held.gatt.connected||reusing)throw Error('Brain chưa sẵn sàng');
          reusing=true;
          try{return await open()}finally{reusing=false}
        }
      };
      ble.requestDevice=async options=>{
        if(held?.gatt?.connected)throw Error('Disconnect this Brain first');
        if(reusing&&held)return held;
        const device=await request(options);
        if(held?.id===device.id)return held;
        if(held)throw Error('Use the same Brain for this group');
        return new Promise((resolve,reject)=>{
          navigator.locks.request('mindx-brain:'+device.id,{ifAvailable:true},lock=>{
            if(!lock||held){
              window.parent.postMessage({type:'brain-busy'},location.origin);
              reject(Error('Brain already assigned'));return;
            }
            held=device;
            resolve(device);
            // Keep the assignment through Bluetooth dropouts until this frame closes.
            return new Promise(()=>{});
          }).catch(reject);
        });
      };
    }
    if(ble&&(!navigator.locks||!/^\d+$/.test(bay)))ble.requestDevice=async()=>{throw Error('Bluetooth unavailable in this workspace')};
  }
  if(new URLSearchParams(location.search).get('mode')==='training'){
    window.__vexTrainingMode=true;
    if(new URLSearchParams(location.search).get('simulation')==='assembly'){
      document.documentElement.dataset.simulation='assembly';
      const compact=document.createElement('link');compact.rel='stylesheet';compact.href='/simulation/editor-compact.css?v=1';document.head.appendChild(compact);
    }
    const lesson=new URLSearchParams(location.search).get('lesson');
    if(lesson?.startsWith('quiz-'))document.documentElement.dataset.homework='true';
    const prefix='training:'+(lesson&&/^[a-zA-Z0-9_-]{1,160}$/.test(lesson)?lesson+':':'');
    if(lesson==='custom'){
      // Keep the original single-workspace training project in Your practice field.
      try{
        const keys=Array.from({length:localStorage.length},(_,i)=>localStorage.key(i));
        for(const key of keys){
          if(!key?.startsWith('training:'))continue;
          const tail=key.slice('training:'.length);
          if(!tail.includes(':')&&localStorage.getItem(prefix+tail)===null)localStorage.setItem(prefix+tail,localStorage.getItem(key));
        }
      }catch{}
    }
    for(const name of ['getItem','setItem','removeItem']){
      const original=Storage.prototype[name];
      Storage.prototype[name]=function(key,...args){return original.call(this,prefix+key,...args);};
    }
  }
  try { window.__vexAutoSaveEnabled=localStorage.getItem('mindx-go-autosave')!=='off'; }
  catch { window.__vexAutoSaveEnabled=true; }
  var startupError = '', finished = false;
  window.addEventListener('error', function (event) {
    if (finished) return;
    var element = event.target;
    if (element && element.tagName === 'SCRIPT') {
      startupError = 'Could not load ' + (element.src || '').split('/').pop() + '. Check your connection and retry.';
    } else if (event.message) {
      startupError = 'The editor could not start: ' + event.message;
    }
  }, true);
  var timer = setInterval(function () {
    if (document.querySelector('.blocklySvg')) {
      finished = true;
      clearInterval(timer);
    } else if (startupError) {
      window.parent.postMessage({type:'vex-editor-error',message:startupError},location.origin);
    }
  }, 1000);
})();
