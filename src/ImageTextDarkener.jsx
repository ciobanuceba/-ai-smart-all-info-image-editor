import React,{useRef,useState} from 'react';
import {UploadCloud,Download,RefreshCw,Image as ImageIcon} from 'lucide-react';

export default function ImageTextDarkener(){
 const [file,setFile]=useState(null),[url,setUrl]=useState(''),[strength,setStrength]=useState(90),[threshold,setThreshold]=useState(245),[mode,setMode]=useState('black'),[message,setMessage]=useState('');
 const canvasRef=useRef(null),imageRef=useRef(null),inputRef=useRef(null);
 const load=f=>{if(!f)return;if(!f.type.startsWith('image/')){setMessage('একটি image ফাইল নির্বাচন করুন।');return;}setFile(f);const next=URL.createObjectURL(f);setUrl(old=>{if(old)URL.revokeObjectURL(old);return next;});setMessage('');};
 const render=()=>{
  const img=imageRef.current,canvas=canvasRef.current;if(!img||!canvas)return;
  canvas.width=img.naturalWidth;canvas.height=img.naturalHeight;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(img,0,0);
  const data=ctx.getImageData(0,0,canvas.width,canvas.height),p=data.data;
  for(let i=0;i<p.length;i+=4){
   const lum=.2126*p[i]+.7152*p[i+1]+.0722*p[i+2];
   if(lum>=threshold)continue;
   const weight=Math.max(0,Math.min(1,(threshold-lum)/Math.max(1,threshold-35)));
   const amount=(strength/100)*weight;
   if(mode==='black'){
    const v=lum*(1-amount);
    p[i]=p[i]*(1-amount)+v*amount;p[i+1]=p[i+1]*(1-amount)+v*amount;p[i+2]=p[i+2]*(1-amount)+v*amount;
   }else{
    const factor=1-amount*.95;p[i]*=factor;p[i+1]*=factor;p[i+2]*=factor;
   }
  }
  ctx.putImageData(data,0,0);setMessage('ছবির লেখা গাঢ় করা হয়েছে। এখন Download চাপুন।');
 };
 const download=()=>{const canvas=canvasRef.current;if(!canvas||!canvas.width){setMessage('আগে Apply করুন।');return;}canvas.toBlob(blob=>{if(!blob)return;const a=document.createElement('a');const u=URL.createObjectURL(blob);a.href=u;a.download=(file?.name||'image').replace(/\\.[^.]+$/,'')+'-dark-text.png';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);},'image/png');};
 const reset=()=>{setFile(null);setUrl(old=>{if(old)URL.revokeObjectURL(old);return '';});setMessage('');if(inputRef.current)inputRef.current.value='';};
 return <div className="pdf-editor">
  <div className="pdf-editor-heading"><div><span className="pdf-editor-kicker">IMAGE ENHANCEMENT</span><h2>Image Text Darkener</h2><p>ছবির রঙিন বা হালকা লেখাকে কালো ও গাঢ় করুন; উজ্জ্বল ব্যাকগ্রাউন্ড যতটা সম্ভব অপরিবর্তিত রাখুন।</p></div></div>
  <input ref={inputRef} type="file" accept="image/*" hidden onChange={e=>load(e.target.files?.[0])}/>
  {!url?<button className="pdf-upload" style={{width:'100%'}} onClick={()=>inputRef.current?.click()}><UploadCloud size={28}/><b>ছবি নির্বাচন করুন</b><span>JPG, PNG, WebP</span></button>:<div className="pdf-canvas-scroll" style={{maxHeight:'65vh',textAlign:'center'}}><img ref={imageRef} src={url} onLoad={render} alt="Original image preview" style={{display:'none'}}/><canvas ref={canvasRef} style={{maxWidth:'100%',height:'auto',background:'#fff'}}/></div>}
  {url&&<><div className="pdf-toolbar"><button onClick={()=>inputRef.current?.click()}>Change image</button><button onClick={reset}>Clear</button></div>
   <div className="pdf-text-controls"><span>লেখা গাঢ় করার মাত্রা</span><input type="range" min="10" max="100" value={strength} onChange={e=>setStrength(Number(e.target.value))} style={{flex:'1',minWidth:120}}/><b>{strength}%</b></div>
   <div className="pdf-text-controls"><span>কোন পিক্সেল ধরবে (Threshold)</span><input type="range" min="150" max="255" value={threshold} onChange={e=>setThreshold(Number(e.target.value))} style={{flex:'1',minWidth:120}}/><b>{threshold}</b></div>
   <div className="pdf-toolbar"><button className={mode==='black'?'chosen':''} onClick={()=>setMode('black')}>রঙিন লেখা কালো করুন</button><button className={mode==='dark'?'chosen':''} onClick={()=>setMode('dark')}>মূল রং রেখে গাঢ় করুন</button><button onClick={render}><RefreshCw size={14}/> Apply</button><button onClick={download}><Download size={14}/> Download PNG</button></div>
  </>}
  {message&&<div className="pdf-editor-message">{message}</div>}
  <p className="pdf-editor-note"><b>টিপস:</b> লেখা পুরো কালো না হলে Threshold ও Strength বাড়ান। ছবির খুব হালকা রঙ বা পাতলা দাগও গাঢ় হতে পারে। মূল ছবি আলাদা থাকে; ফলাফল নতুন PNG হিসেবে ডাউনলোড হবে।</p>
 </div>;
}
