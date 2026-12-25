// Operatie Knalkaart 2027 · local-only audiovisual copies.
const mint='#afe1c1',paper='#f2f6ec',red='#ff7165';
const votes={'not-guilty':'Onschuldig',guilty:'Schuldig',silent:'Zwijgrecht'};
const tidy=t=>(t||'').replace(/\s+/gu,' ').trim();
const mono=n=>'bold '+n+'px "Liberation Mono","Courier New",monospace';
const sans=n=>'bold '+n+'px "Liberation Sans",Arial,"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
const graphemes=t=>typeof Intl.Segmenter==='function'?
  Array.from(new Intl.Segmenter('nl',{granularity:'grapheme'}).segment(t),s=>s.segment):Array.from(t);
function wrap(ctx,text,width){
  const lines=[];let line='';
  for(const word of tidy(text).split(' ')){
    const joined=line?line+' '+word:word;
    if(ctx.measureText(joined).width<=width){line=joined;continue;}
    if(line)lines.push(line);
    line='';
    if(ctx.measureText(word).width<=width){line=word;continue;}
    for(const g of graphemes(word)){
      if(line&&ctx.measureText(line+g).width>width){lines.push(line);line='';}
      line+=g;
    }
  }
  if(line)lines.push(line);
  return lines;
}
// A single screen per field. Fit all lines inside the safe area before recording.
function fitBlock(ctx,body){
  let paragraphs=body.split(/(?:\r?\n[ \t]*){2,}/).map(tidy).filter(Boolean);
  if(paragraphs.length>5)paragraphs=[tidy(body)];
  for(let size=66;size>=8;size--){
    ctx.font=sans(size);
    const lines=[],offsets=[];
    let y=0;
    for(const paragraph of paragraphs){
      if(lines.length)y+=size*.49;
      for(const row of wrap(ctx,paragraph,842)){
        lines.push(row);offsets.push(y);y+=size*1.245;
      }
    }
    const height=y-size*.245;
    if(height<=931)return {size,lines,offsets,height};
  }
  throw Error('De tekst past niet in het afschrift.');
}
// Text and keys use the same timeline. Wrap the complete text only once,
// so lines stay in place as characters appear and the last lines always fit.
function typePlan(lines,seconds){
  const rows=lines.map(graphemes);
  const count=rows.reduce((n,row)=>n+row.length,0);
  const start=.08;
  const span=Math.min(seconds*.36-start,1.65,(count-1)*.059,.44+(count-1)*.005);
  const end=start+span;
  const keys=[start];
  if(count>1){
    const steps=Math.min(count-1,Math.max(1,Math.round(span/.068)));
    for(let i=1;i<=steps;i++){
      const n=Math.round((count-1)*i/steps);
      keys.push(start+span*n/(count-1));
    }
  }
  return {rows,count,start,end,keys};
}
export function plan(ctx,own,location=false){
  const pv=String(own.id).padStart(3,'0');
  const city=location?[tidy(own.city),({BE:'BE',NL:'NL'})[own.country]].filter(Boolean).join(' / '):'';
  const scenes=[];let duration=0;
  function add(label,seconds,block={}){
    const typing=block.lines?.length?typePlan(block.lines,seconds):null;
    scenes.push({label,lines:[],at:duration,seconds,typing,...block});duration+=seconds;
  }
  // The timeline always lasts exactly 15 seconds, including sparse entries.
  const hasPlea=Boolean(votes[own.vote]);
  const fields=[['VERKLARING',own.message],['WENS VOOR 2027',own.wish]].filter(([,body])=>tidy(body));
  add('intro',1.2);
  add('alias',1.3);
  if(fields.length===2){
    for(const [label,body] of fields)add(label,hasPlea?4.75:5.5,fitBlock(ctx,body));
    if(hasPlea)add('SCHULDVRAAG',1.5,{lines:[votes[own.vote]]});
  }else if(fields.length===1){
    const [label,body]=fields[0];
    add(label,hasPlea?6.5:7.5,fitBlock(ctx,body));
    if(hasPlea)add('SCHULDVRAAG',2.5,{lines:[votes[own.vote]]});
    add('dossier',hasPlea?2:3.5);
  }else{
    add('SCHULDVRAAG',4,{lines:[votes[own.vote]||'Geen antwoord']});
    add('dossier',3);
    add('greeting',4);
  }
  add('outro',1.5);
  return {pv,name:tidy(own.codename),city,scenes,duration};
}
export function draw(c,img,film,time){
  const w=c.canvas.width;
  c.setTransform(w/1080,0,0,w/1080,0,0);
  const scene=film.scenes.filter(s=>s.at<=time).pop()||film.scenes[0];
  const t=time-scene.at, intro=scene.label==='intro',end=scene.label==='outro';
  function rect(x,y,b,h,col){c.fillStyle=col;c.fillRect(x,y,b,h);}
  function text(s,x,y,font,color=paper,max=860){
    c.fillStyle=color;c.font=font;c.fillText(s,x,y,max);
  }
  rect(0,0,1080,1920,'#071411');
  if(img){
    const scale=1.04+.10*(t/scene.seconds)+.04*(time/film.duration);
    c.drawImage(img,540*(1-scale),960*(1-scale),1080*scale,1920*scale);
  }
  rect(0,0,1080,1920,intro?'#04171252':scene.label==='alias'?'#02160fb0':'#03130fdc');
  if(intro){
    const shade=c.createLinearGradient(0,600,0,1480);
    shade.addColorStop(0,'#04100d11');shade.addColorStop(1,'#04100dfc');
    rect(0,600,1080,1320,shade);
  }
  for(let y=0;y<1920;y+=7)rect(0,y,1080,1,'#c7ffe80c');
  rect(0,(time*360)%1920,1080,3,'#cefbe616');
  for(const x of [68,1012])for(const y of [162,1710]){
    rect(x,y,x<500?48:-48,3,mint);rect(x,y,3,y<500?48:-48,mint);
  }
  text('DOSSIER  BE–NL / 2027',112,263,mono(34),mint);
  if(time%1<.68)rect(850,239,21,21,red);
  text('REC',888,263,mono(34));
  rect(112,302,856,2,'#90baa580');
  if(intro){
    text('AFSCHRIFT   /   PV '+film.pv,112,1088,mono(38),mint);
    text('Operatie',105,1228,sans(133));
    text('Knalkaart',105,1360,sans(133));
    text('2027',105,1494,sans(133),mint);
  }else if(scene.label==='alias'){
    rect(0,644,1080,554,'#041310c9');
    text('PV '+film.pv+'  /  CODENAAM',112,778,mono(40),mint);
    text(film.name,108,954,sans(115));
    if(film.city)text(film.city,112,1073,mono(38),mint);
  }else if(scene.label==='dossier'||scene.label==='greeting'){
    const greeting=scene.label==='greeting';
    text('PV '+film.pv+'  /  OPERATIE KNALKAART',112,645,mono(38),mint);
    text(greeting?'Gelukkig':'Afschrift',108,885,sans(138));
    text(greeting?'nieuwjaar,':'vrijgegeven.',108,1025,sans(138));
    text(greeting?'medeplichtige.':film.name,112,1175,sans(79),mint);
  }else if(!end){
    const plea=scene.label==='SCHULDVRAAG';
    text('PV '+film.pv+'  /  '+scene.label,112,389,mono(37),mint);
    const start=plea?925:540+(931-scene.height)/2;
    text(plea?'Hoe pleit u?':film.name,110,start-78,sans(58),mint);
    rect(112,start-39,90+500*t/scene.seconds,5,mint);
    const {rows,count,start:begin,end:done}=scene.typing;
    let visible=t<begin?0:t>=done?count:1+Math.floor((count-1)*(t-begin)/(done-begin));
    const size=plea?116:scene.size;
    for(const [i,row] of rows.entries()){
      const y=plea?1040:start+size*.8+scene.offsets[i];
      const active=visible<row.length;
      const str=active?row.slice(0,visible).join(''):scene.lines[i];
      text(str,112,y,sans(size),active?mint:paper,848);
      if(active){
        const x=112+Math.min(848,c.measureText(str).width);
        rect(x+3,y-size*.77,Math.max(3,size*.065),size*.86,mint);
        break;
      }
      visible-=row.length;
    }
  }else{
    text('BESLUIT   /   PV '+film.pv,112,556,mono(39),mint);
    text(film.name,108,693,sans(87));
    if(t>=.13){
      c.save();c.translate(540,911);c.rotate(-.083);
      const k=1+.22*Math.max(0,1-(t-.13)*9);c.scale(k,k);
      c.strokeStyle=red;c.lineWidth=8;c.strokeRect(-426,-90,852,180);
      c.lineWidth=2;c.strokeRect(-412,-76,824,152);
      text('MEDEPLICHTIG',-367,32,mono(102),red,736);
      c.restore();
    }
    if(t>.30){text('Aan een knallend',110,1216,sans(77));text('2027.',106,1356,sans(140),mint);}
  }
  rect(112,1552,856,3,'#43564d');rect(112,1552,856*time/film.duration,3,mint);
  text('FICTIEF DOSSIER',112,1630,mono(31),mint);
  text('FinchLabs',770,1630,mono(31),mint);
  if((intro||end||scene.label==='alias')&&t<.095)for(let i=0;i<5;i++)rect(0,(time*3015+i*281)%1920,1080,5+i*3,'#bcffda4a');
  if(time>film.duration-.15)rect(0,0,1080,1920,'rgba(2,10,9,'+Math.min(1,(time-film.duration+.15)/.15)+')');
}
// Mono sound bed with short radio signals, typing and a stamp.
export function soundtrack(film,rate){
  const pcm=new Float32Array(Math.ceil(film.duration*rate));
  function hit(at,hz,amp,decay,noise){
    const offset=Math.round(at*rate);
    for(let i=0;i<rate*decay*5&&offset+i<pcm.length;i++){
      const t=i/rate;
      pcm[offset+i]+=amp*Math.exp(-t/decay)*(Math.sin(6.283*hz*t)+(Math.random()-.5)*noise);
    }
  }
  for(let i=0;i<pcm.length;i++){
    const t=i/rate;
    pcm[i]=(.038*Math.sin(6.283*61*t)+.018*Math.sin(6.283*123*t)) * Math.min(1,t*4,(film.duration-t)*2);
  }
  for(const s of film.scenes){
    hit(s.at+.04,880,.115,.045,.5);
    if(s.label==='intro')hit(.19,1230,.1,.06,.2);
    else if(s.label==='outro'){hit(s.at+.13,78,.51,.19,.12);hit(s.at+.13,164,.23,.053,1.3);}
    else if(s.typing)s.typing.keys.forEach((offset,i)=>{
      // Mechanical key impact, followed by a softer release.
      const at=s.at+offset,accent=1+.13*Math.cos(i*2.7);
      hit(at,530+((i*97)%290),.135*accent,.010,1.65);
      hit(at,160+((i*31)%75),.101*accent,.012,.22);
      hit(at+.023,1150+((i*53)%220),.049,.006,1.4);
    });
  }
  return pcm;
}
const codecs=['video/mp4;codecs=avc1.42E028,mp4a.40.2','video/mp4','video/webm;codecs=vp8,opus','video/webm'];
export function openCopy(own){
  const dialog=document.createElement('dialog');
  dialog.className='pv-copy';
  dialog.setAttribute('aria-labelledby','pv-title');
  dialog.innerHTML=`
    <div class="pv-top"><h2 id="pv-title">AFSCHRIFT / PV <span></span></h2>
      <button type="button" class="text-btn" data-pv="close">Sluiten</button></div>
    <div data-pv="setup">
      <p>Uw afschrift bevat uw codenaam en de laatst opgeslagen verklaring, wens en antwoord op de schuldvraag, voor zover ingevuld.</p>
      <p class="pv-note">Controleer de inhoud voor u deelt. Niet-opgeslagen wijzigingen komen niet in beeld.</p>
      <label data-pv="place"><input type="checkbox" data-pv="location"> Plaats en land vermelden</label>
      <label><input type="checkbox" data-pv="sound" checked> Geluidseffecten</label>
      <label><input type="checkbox" data-pv="light"> Lagere resolutie (720p)</label>
      <button type="button" class="primary" data-pv="make">Afschrift aanmaken</button>
    </div>
    <div data-pv="record" hidden>
      <canvas aria-label="Opname van uw verklaring"></canvas>
      <progress max="1" value="0" aria-label="Voortgang"></progress>
      <button type="button" class="secondary" data-pv="cancel">Annuleren</button>
    </div>
    <div data-pv="result" hidden>
      <video controls playsinline preload="metadata" aria-label="Voorbeeld van uw afschrift"></video>
      <div class="pv-actions"><a class="primary" data-pv="save">Afschrift opslaan</a>
      <button type="button" class="primary" data-pv="share" hidden>Afschrift delen</button></div>
      <button type="button" class="text-btn" data-pv="again">Opnieuw aanmaken</button>
    </div>
    <p role="status" aria-live="polite" class="pv-note" data-pv="status"></p>`;
  if(!document.getElementById('pv-style')){
    const link=document.createElement('link');link.id='pv-style';link.rel='stylesheet';
    link.href=new URL('./afschrift.css?v=1',import.meta.url).href;document.head.append(link);
  }
  document.body.append(dialog);
  const q=s=>dialog.querySelector(s),part=k=>q('[data-pv="'+k+'"]');
  const canvas=q('canvas'),ctx=canvas.getContext('2d',{alpha:false}),video=q('video');
  const photo=new Image();photo.src=new URL('./loods.jpg',import.meta.url).href;
  const ready=photo.decode?.().catch(()=>null);
  const status=m=>part('status').textContent=m;
  let job=null,url=null,file=null;
  function show(key){
    for(const k of ['setup','record','result'])part(k).hidden=k!==key;
    dialog.scrollTop=0;
  }
  function release(){
    if(job){
      const j=job;job=null;
      cancelAnimationFrame(j.raf);clearTimeout(j.timer);
      if(j.rec&&j.rec.state!=='inactive')try{j.rec.stop();}catch{}
      j.stream?.getTracks().forEach(track=>track.stop());
      if(j.ac)j.ac.close().catch(()=>{});
    }
  }
  function reset(){
    release();
    video.pause();video.removeAttribute('src');video.load();
    if(url)URL.revokeObjectURL(url);
    url=null;file=null;part('save').removeAttribute('href');
    canvas.width=1;canvas.height=1;
  }
  function currentPlan(){
    return plan(ctx,own,part('location').checked);
  }
  function setup(){
    reset();show('setup');
    status('15 seconden · Volledige tekst. Pauzeer de video om rustig te lezen.');
  }
  function close(){
    if(!dialog.isConnected)return;
    document.removeEventListener('visibilitychange',visibility);
    window.removeEventListener('pagehide',close);
    reset();dialog.close();dialog.remove();
  }
  function visibility(){
    if(document.hidden&&job){setup();status('Opname onderbroken. Houd deze pagina open en probeer opnieuw.');}
  }
  function failed(j){
    if(j!==job)return;
    setup();part('light').checked=true;
    status('Opname mislukt. Probeer 720p zonder geluid of open het dossier in een andere browser.');
  }
  function finish(j){
    if(job!==j)return;
    if(!j.ended||!j.parts.length)return failed(j);
    const type=(j.parts[0].type||j.rec.mimeType).split(';')[0];
    const ext=type.includes('mp4')?'mp4':'webm';
    file=new File(j.parts,['Operatie-2027-PV-'+j.film.pv+'.'+ext],{type});
    release();
    url=URL.createObjectURL(file);
    video.src=url;
    part('save').href=url;part('save').download=file.name;
    let share=false;
    try{share=!!navigator.share&&!!navigator.canShare?.({files:[file]});}catch{}
    part('share').hidden=!share;
    show('result');
    status('AFSCHRIFT BESCHIKBAAR · '+ext.toUpperCase()+' · '+(file.size/1e6).toFixed(1)+' MB'+(j.sound?'':' · zonder geluid')+
      (share?'':' · Sla het bestand op om het zelf te delen.'));
  }
  async function make(){
    if(job)return;
    const j=job={parts:[],sound:part('sound').checked};
    try{
      const film=j.film=currentPlan();
      show('record');q('progress').value=0;
      status('Blijf op deze pagina tot het afschrift klaar is.');
      j.timer=setTimeout(()=>failed(j),15000);
      if(j.sound){
        const Audio=window.AudioContext||window.webkitAudioContext;
        j.ac=new Audio();
        await j.ac.resume();
        if(job!==j)return;
        j.out=j.ac.createMediaStreamDestination();
        const pcm=soundtrack(film,j.ac.sampleRate);
        const buffer=j.ac.createBuffer(1,pcm.length,j.ac.sampleRate);
        buffer.getChannelData(0).set(pcm);
        j.source=j.ac.createBufferSource();j.source.buffer=buffer;j.source.connect(j.out);
      }
      await ready;
      if(job!==j)return;
      const img=photo.naturalWidth?photo:null;
      const formats=[...new Set(codecs.map(s=>j.sound?s:s.split(',')[0]))];
      for(const size of part('light').checked?[720]:[1080,720]){
        canvas.width=size;canvas.height=size*16/9;
        draw(ctx,img,film,0);
        const stream=j.stream=canvas.captureStream(30);
        if(j.sound)stream.addTrack(j.out.stream.getAudioTracks()[0]);
        for(const mimeType of formats){
          try{
            if(MediaRecorder.isTypeSupported&&!MediaRecorder.isTypeSupported(mimeType))continue;
            const rec=new MediaRecorder(stream,{mimeType,videoBitsPerSecond:size===1080?3200000:1800000});
            rec.ondataavailable=e=>{if(e.data.size)j.parts.push(e.data);};
            rec.onerror=()=>failed(j);
            rec.onstop=()=>finish(j);
            rec.start();j.rec=rec;break;
          }catch{}
        }
        if(j.rec)break;
        stream.getVideoTracks().forEach(tr=>tr.stop());
      }
      if(!j.rec)throw Error('encoder');
      clearTimeout(j.timer);j.timer=setTimeout(()=>failed(j),film.duration*1000+12000);
      const start=performance.now();
      j.source?.start();
      let previous=-1;
      function frame(){
        if(job!==j)return;
        const t=(performance.now()-start)/1000;
        if(t>=film.duration){
          j.ended=true;
          status('Afschrift wordt afgewerkt…');
          if(j.rec.state!=='inactive')j.rec.stop();
          return;
        }
        if(Math.floor(t*30)!==previous){
          previous=Math.floor(t*30);draw(ctx,img,film,t);
          q('progress').value=t/film.duration;
          if(j.left!==Math.ceil(film.duration-t)){
            j.left=Math.ceil(film.duration-t);
            status('Houd deze pagina open · nog '+j.left+' s');
          }
        }
        j.raf=requestAnimationFrame(frame);
      }
      frame();
    }catch{failed(j);}
  }
  part('share').onclick=async()=>{
    if(!file)return;
    try{await navigator.share({files:[file]});}
    catch(e){if(e.name!=='AbortError')status('Delen lukt hier niet. Sla het afschrift eerst op.');}
  };
  part('close').onclick=close;dialog.oncancel=e=>{e.preventDefault();close();};
  part('again').onclick=part('cancel').onclick=setup;
  part('make').onclick=make;
  part('place').hidden=!(own.city||['BE','NL'].includes(own.country));
  q('h2 span').textContent=String(own.id).padStart(3,'0');
  if(!window.AudioContext&&!window.webkitAudioContext){part('sound').checked=false;part('sound').disabled=true;}
  dialog.showModal();
  document.addEventListener('visibilitychange',visibility);
  window.addEventListener('pagehide',close);
  if(!ctx||!canvas.captureStream||!window.MediaRecorder){
    part('setup').hidden=true;
    status('Deze browser kan geen video opnemen. Gebruik een browser met ondersteuning voor video-opname. Uw verklaring blijft bewaard.');
  }else setup();
  return close;
}
