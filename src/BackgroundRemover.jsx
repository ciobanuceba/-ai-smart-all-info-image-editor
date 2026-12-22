import React, { useRef, useState } from 'react';
import { UploadCloud, Download, RefreshCw, Trash2, Eraser } from 'lucide-react';

export default function BackgroundRemover(){
 const picker=useRef(null), canvasRef=useRef(null);
 const [file,setFile]=useState(null),[image,setImage]=useState(null),[tolerance,setTolerance]=useState(38),[feather,setFeather]=useState(12),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const load=e=>{const f=e.target.files?.[0];if(!f)return;setFile(f);setMessage('');const url=URL.createObjectURL(f);const img=new Image();img.onload=()=>{setImage(img);URL.revokeObjectURL(url)};img.onerror=()=>setMessage('ছবিটি খোলা যাচ্ছে না।');img.src=url;};
 const remove=()=>{if(!image)return;setBusy(true);setMessage('');try{
  const c=canvasRef.current,ctx=c.getContext('2d',{willReadFrequently:true});c.width=image.naturalWidth;c.height=image.naturalHeight;ctx.clearRect(0,0,c.width,c.height);ctx.drawImage(image,0,0);
  const data=ctx.getImageData(0,0,c.width,c.height),p=data.data,w=c.width,h=c.height;
  const sample=(x,y)=>{const i=(Math.max(0,Math.min(h-1,y))*w+Math.max(0,Math.min(w-1,x)))*4;return [p[i],p[i+1],p[i+2]]};
  const corners=[sample(0,0),sample(w-1,0),sample(0,h-1),sample(w-1,h-1)];
  const bg=[0,1,2].map(k=>corners.reduce((s,v)=>s+v[k],0)/4);
  const tol=tolerance*2.55,soft=Math.max(1,feather*2.55);
  for(let i=0;i<p.length;i+=4){const d=Math.sqrt((p[i]-bg[0])**2+(p[i+1]-bg[1])**2+(p[i+2]-bg[2])**2);if(d<=tol)p[i+3]=0;else if(d<tol+soft)p[i+3]=Math.round(p[i+3]*(d-tol)/soft);}
  ctx.putImageData(data,0,0);setMessage('ব্যাকগ্রাউন্ড সরানো হয়েছে। স্বচ্ছ PNG ডাউনলোড করুন।');
 }catch(e){setMessage('ছবি প্রসেস করা যায়নি।')}finally{setBusy(false)}};
 const save=()=>{const c=canvasRef.current;if(!c)return;c.toBlob(b=>{if(!b)return;const u=URL.createObjectURL(b),a=document.createElement('a');a.href=u;a.download=(file?.name.replace(/\.[^.]+$/,'')||'image')+'-no-background.png';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)},'image/png')};
 const clear=()=>{setFile(null);setImage(null);setMessage('');if(picker.current)picker.current.value=''};
 return <section style={{padding:18,border:'1px solid #334155',borderRadius:16,background:'var(--panel,#111827)',color:'inherit'}}>
  <div style={{display:'flex',alignItems:'center',gap:10,marginBottom:14}}><Eraser size={22}/><div><h2 style={{margin:0}}>Background Remover</h2><p style={{margin:'4px 0',opacity:.7}}>ছবির একরঙা ব্যাকগ্রাউন্ড স্বচ্ছ করে PNG ডাউনলোড করুন।</p></div></div>
  <input ref={picker} type="file" accept="image/*" hidden onChange={load}/>
  <button onClick={()=>picker.current?.click()} style={{width:'100%',padding:18,border:'1px dashed #8292aa',borderRadius:12,background:'transparent',color:'inherit'}}><UploadCloud/> <b>ছবি নির্বাচন করুন</b><div style={{fontSize:12,opacity:.7}}>JPG, PNG বা WebP</div></button>
  {image&&<><div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(220px,1fr))',gap:12,marginTop:16}}>
   <div><b>Original image</b><img src={image.src} alt="Original" style={{display:'block',width:'100%',maxHeight:360,objectFit:'contain',marginTop:8,background:'#e5e7eb',borderRadius:8}}/></div>
   <div><b>Transparent result</b><canvas ref={canvasRef} style={{display:'block',width:'100%',maxHeight:360,objectFit:'contain',marginTop:8,background:'repeating-conic-gradient(#ddd 0% 25%,#fff 0% 50%) 50%/18px 18px',borderRadius:8}}/></div>
  </div>
  <label style={{display:'block',marginTop:16}}>Background tolerance: {tolerance}<input type="range" min="5" max="100" value={tolerance} onChange={e=>setTolerance(+e.target.value)} style={{display:'block',width:'100%'}}/></label>
  <label style={{display:'block',marginTop:10}}>Edge softness: {feather}<input type="range" min="0" max="50" value={feather} onChange={e=>setFeather(+e.target.value)} style={{display:'block',width:'100%'}}/></label>
  <p style={{fontSize:12,opacity:.7}}>এটি ছবির চার কোণার রংকে ব্যাকগ্রাউন্ড ধরে সরায়। একরঙা সাদা/সবুজ/নীল ব্যাকগ্রাউন্ডে ভালো কাজ করে; জটিল ব্যাকগ্রাউন্ডে AI remover-এর মতো নিখুঁত নাও হতে পারে।</p>
  <div style={{display:'flex',gap:8,flexWrap:'wrap'}}><button onClick={remove} disabled={busy} style={{padding:'11px 16px',border:0,borderRadius:8,background:'#6658d3',color:'white'}}><Eraser size={16}/> {busy?'Processing…':'Remove background'}</button><button onClick={save} style={{padding:'11px 16px',border:0,borderRadius:8,background:'#16845d',color:'white'}}><Download size={16}/> Download PNG</button><button onClick={clear} style={{padding:'11px 16px',borderRadius:8}}><Trash2 size={16}/> Clear</button></div>
  </>}
  {message&&<p role="status" style={{marginTop:12}}>{message}</p>}
 </section>;
}
