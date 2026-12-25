// Small ISO BMFF writer for AVC (baseline, no reordering) and AAC-LC.
// Only compressed packets are retained; all frame timestamps are deterministic.
const bytes=(...a)=>Uint8Array.from(a);
const ascii=s=>bytes(...Array.from(s,c=>c.charCodeAt(0)));
const zeros=n=>new Uint8Array(n);
function u16(n){return bytes(n>>>8,n)}
function u32(n){return bytes(n>>>24,n>>>16,n>>>8,n)}
function cat(...parts){const a=new Uint8Array(parts.reduce((n,p)=>n+p.byteLength,0));let o=0;for(const p of parts){a.set(p,o);o+=p.byteLength}return a}
function box(name,...parts){const data=cat(...parts);return cat(u32(data.length+8),ascii(name),data)}
function full(name,flags,...parts){return box(name,u32(flags),...parts)}
const matrix=cat(u32(0x10000),zeros(12),u32(0x10000),zeros(12),u32(0x40000000));
function descriptor(tag,data){let n=data.length,a=[n&127];while(n>>>=7)a.unshift((n&127)|128);return cat(bytes(tag,...a),data)}
function sampleEntry(t){
 if(t.video)return box('avc1',zeros(6),u16(1),zeros(16),u16(t.width),u16(t.height),u32(0x480000),u32(0x480000),zeros(4),u16(1),zeros(32),u16(24),u16(0xffff),box('avcC',t.config));
 const decoder=descriptor(4,cat(bytes(0x40,0x15,0,0,0),u32(96000),u32(96000),descriptor(5,t.config)));
 const es=descriptor(3,cat(u16(2),bytes(0),decoder,descriptor(6,bytes(2))));
 return box('mp4a',zeros(6),u16(1),zeros(8),u16(1),u16(16),zeros(4),u32(t.scale*65536),full('esds',0,es));
}
function track(t,offset,duration){
 const id=t.video?1:2, n=t.samples.length, mediaDuration=n*t.delta;
 const keys=t.video?t.samples.flatMap((s,i)=>s.key?[u32(i+1)]:[]):[];
 const stbl=box('stbl',
  full('stsd',0,u32(1),sampleEntry(t)),
  full('stts',0,u32(1),u32(n),u32(t.delta)),
  full('stsc',0,u32(1),u32(1),u32(n),u32(1)),
  full('stsz',0,u32(0),u32(n),...t.samples.map(s=>u32(s.data.length))),
  full('stco',0,u32(1),u32(offset)),
  ...(t.video?[full('stss',0,u32(keys.length),...keys)]:[]));
 const minf=box('minf',t.video?full('vmhd',1,zeros(8)):full('smhd',0,zeros(4)),
  box('dinf',full('dref',0,u32(1),full('url ',1))),stbl);
 const mdia=box('mdia',full('mdhd',0,zeros(8),u32(t.scale),u32(mediaDuration),u16(0x55c4),u16(0)),
  full('hdlr',0,zeros(4),ascii(t.video?'vide':'soun'),zeros(12),ascii(t.video?'Video\0':'Sound\0')),minf);
 const tkhd=full('tkhd',7,zeros(8),u32(id),zeros(4),u32(duration),zeros(8),u16(0),u16(0),u16(t.video?0:256),u16(0),matrix,u32(t.video?t.width*65536:0),u32(t.video?t.height*65536:0));
 // The movie ends at exactly the planned duration, trimming any AAC padding.
 const edit=box('edts',full('elst',0,u32(1),u32(duration),u32(t.trim||0),u16(1),u16(0)));
 return box('trak',tkhd,edit,mdia);
}
export function makeMP4(video,audio,seconds){
 const duration=Math.round(seconds*1000),tracks=audio?[video,audio]:[video];
 for(const t of tracks){if(!t.config?.length||!t.samples.length||t.samples.length*t.delta-(t.trim||0)<seconds*t.scale)throw Error('Onvolledige videotrack of audiotrack');}
 if(!video.samples[0].key)throw Error('Startbeeld ontbreekt');
 const ftyp=box('ftyp',ascii('isom'),u32(512),ascii('isomiso2avc1mp41'));
 const mvhd=full('mvhd',0,zeros(8),u32(1000),u32(duration),u32(65536),u16(256),zeros(10),matrix,zeros(24),u32(tracks.length+1));
 function moov(offset){return box('moov',mvhd,...tracks.map(t=>{const tr=track(t,offset,duration);offset+=t.samples.reduce((n,s)=>n+s.data.length,0);return tr}))}
 let header=moov(0);header=moov(ftyp.length+header.length+8);
 const parts=tracks.flatMap(t=>t.samples.map(s=>s.data));
 const size=8+parts.reduce((n,p)=>n+p.length,0);
 return new Blob([ftyp,header,u32(size),ascii('mdat'),...parts],{type:'video/mp4'});
}
const pause=()=>new Promise(r=>setTimeout(r,0));
const copy=chunk=>{const data=new Uint8Array(chunk.byteLength);chunk.copyTo(data);return data};
const desc=v=>v?new Uint8Array(v instanceof ArrayBuffer?v:v.buffer,v.byteOffset||0,v.byteLength).slice():null;
export async function exportMp4({canvas,film,draw,soundtrack,sound,light,active,progress}){
 if(typeof VideoEncoder==='undefined'||typeof VideoFrame==='undefined'||(sound&&(typeof AudioEncoder==='undefined'||typeof AudioData==='undefined')))return null;
 const fps=24,total=film.duration*fps;
 const timeout=async work=>{
   let timer;
   try{return await Promise.race([work,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Encoder reageert niet')),6000)})])}
   finally{clearTimeout(timer)}
 };
 const ac={codec:'mp4a.40.2',sampleRate:48000,numberOfChannels:1,bitrate:96000};
 if(sound){try{if(!(await timeout(AudioEncoder.isConfigSupported(ac))).supported)return null}catch{return null}}
 const sizes=light?[720]:[1080,720];
 for(const width of sizes){
  if(!active())throw Error('Geannuleerd');
  const height=width*16/9;
  const cfg={codec:width===1080?'avc1.420028':'avc1.42001f',width,height,bitrate:width===1080?3200000:1800000,framerate:fps,avc:{format:'avc'},latencyMode:'quality'};
  let supported=false;
  try{supported=(await timeout(VideoEncoder.isConfigSupported(cfg))).supported}catch{}
  if(!supported)continue;
  const video={video:true,width,height,scale:fps,delta:1,samples:[]},audio={video:false,scale:48000,delta:1024,samples:[]};
  let ve,ae,failure;
  const guard=()=>{if(!active())throw Error('Geannuleerd');if(failure)throw failure};
  try{
   canvas.width=width;canvas.height=height;
   ve=new VideoEncoder({output(chunk,meta){
    if(meta?.decoderConfig?.description)video.config=desc(meta.decoderConfig.description);
    video.samples.push({data:copy(chunk),key:chunk.type==='key',timestamp:chunk.timestamp});
   },error:e=>{failure=e}});
   ve.configure(cfg);
   for(let i=0;i<total;i++){
    guard();
    const t=i/fps, timestamp=Math.round(t*1e6),duration=Math.round((i+1)*1e6/fps)-timestamp;
    draw(t);
    const frame=new VideoFrame(canvas,{timestamp,duration});
    try{ve.encode(frame,{keyFrame:i%48===0})}finally{frame.close()}
    // Bounded queue, always yield to native encoding and UI, even on a slow phone.
    const deadline=performance.now()+4000;while(ve.encodeQueueSize>5){guard();if(performance.now()>deadline)throw Error("Video geblokkeerd");await pause()}
    if(i%3===0){progress((i+1)/total*.92);await pause()}
   }
   await timeout(ve.flush());guard();
   if(video.samples.length!==total || video.samples.some((s,i)=>Math.abs(s.timestamp-Math.round(i*1e6/fps))>1000))throw Error('Videoframes ontbreken of hebben onjuiste volgorde');
   if(sound){
    ae=new AudioEncoder({output(chunk,meta){
     if(meta?.decoderConfig?.description)audio.config=desc(meta.decoderConfig.description);
     audio.samples.push({data:copy(chunk),timestamp:chunk.timestamp});
    },error:e=>{failure=e}});
    ae.configure(ac);
    const pcm=soundtrack(film,48000);
    // Pad the last AAC frame. The edit list preserves 20 seconds of playback.
    for(let i=0;i<pcm.length+2048;i+=1024){
     guard();
     const plane=new Float32Array(1024);plane.set(pcm.subarray(i,i+1024));
     const data=new AudioData({format:'f32',sampleRate:48000,numberOfFrames:1024,numberOfChannels:1,timestamp:Math.round(i*1e6/48000),data:plane});
     try{ae.encode(data)}finally{data.close()}
     const deadline=performance.now()+4000;while(ae.encodeQueueSize>12){guard();if(performance.now()>deadline)throw Error("Audio geblokkeerd");await pause()}
    }
    await timeout(ae.flush());guard();
    // Some encoders report priming with negative timestamps.
    audio.trim=Math.max(0,Math.round(-(audio.samples[0]?.timestamp||0)*48000/1e6));
    if(audio.samples.some((s,i)=>Math.abs(s.timestamp-(audio.samples[0].timestamp+i*1024*1e6/48000))>50))throw Error('Audio heeft ontbrekende pakketten');
    audio.config=bytes(0x11,0x88); // AAC-LC, 48 kHz, mono
   }
   progress(1);return makeMP4(video,sound?audio:null,film.duration);
  }catch(error){if(!active())throw error;console.warn('PV Direct export',error)}
  finally{try{ve?.close()}catch{}try{ae?.close()}catch{}}
 }
 return null;
}
