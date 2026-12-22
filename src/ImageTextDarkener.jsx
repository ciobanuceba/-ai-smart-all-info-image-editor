import React,{useRef,useState} from 'react';
import {UploadCloud,Download,RefreshCw} from 'lucide-react';
import {PDFDocument} from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
pdfjsLib.GlobalWorkerOptions.workerSrc=pdfWorkerUrl;

export default function ImageTextDarkener(){
 const [file,setFile]=useState(null),[url,setUrl]=useState(''),[strength,setStrength]=useState(90),[threshold,setThreshold]=useState(245),[mode,setMode]=useState('black'),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
 const canvasRef=useRef(null),imageRef=useRef(null),inputRef=useRef(null),processedRef=useRef(false);
 const isPdf=!!file&&(file.type==='application/pdf'||file.name.toLowerCase().endsWith('.pdf'));
 const load=f=>{if(!f)return;if(!f.type.startsWith('image/')&&f.type!=='application/pdf'&&!f.name.toLowerCase().endsWith('.pdf')){setMessage('JPG, PNG, WebP অথবা PDF ফাইল নির্বাচন করুন।');return;}setFile(f);processedRef.current=false;const next=URL.createObjectURL(f);setUrl(old=>{if(old)URL.revokeObjectURL(old);return next;});setMessage('');};
 const darkenCanvas=(canvas)=>{
  const ctx=canvas.getContext('2d',{willReadFrequently:true}),data=ctx.getImageData(0,0,canvas.width,canvas.height),p=data.data;
  for(let i=0;i<p.length;i+=4){
   const lum=.2126*p[i]+.7152*p[i+1]+.0722*p[i+2];if(lum>=threshold)continue;
   const weight=Math.max(0,Math.min(1,(threshold-lum)/Math.max(1,threshold-35))),amount=(strength/100)*weight;
   if(mode==='black'){const v=lum*(1-amount);p[i]=p[i]*(1-amount)+v*amount;p[i+1]=p[i+1]*(1-amount)+v*amount;p[i+2]=p[i+2]*(1-amount)+v*amount;}
   else{const factor=1-amount*.95;p[i]*=factor;p[i+1]*=factor;p[i+2]*=factor;}
  }ctx.putImageData(data,0,0);return canvas;
 };
 const renderImage=()=>{const img=imageRef.current,canvas=canvasRef.current;if(!img||!canvas)return;canvas.width=img.naturalWidth;canvas.height=img.naturalHeight;const ctx=canvas.getContext('2d');ctx.drawImage(img,0,0);darkenCanvas(canvas);processedRef.current=true;setMessage('ছবির লেখা গাঢ় করা হয়েছে।');};
 const apply=async()=>{
  if(!file)return;setBusy(true);setMessage('');
  try{
   if(isPdf){
    const data=await file.arrayBuffer(),doc=await pdfjsLib.getDocument({data}).promise,previewCanvas=canvasRef.current;
    const out=await PDFDocument.create();
    for(let n=1;n<=doc.numPages;n++){
     const page=await doc.getPage(n),viewport=page.getViewport({scale:2});
     const canvas=document.createElement('canvas');canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
     await page.render({canvasContext:canvas.getContext('2d',{alpha:false}),viewport,background:'#ffffff'}).promise;
     darkenCanvas(canvas);
     if(n===1&&previewCanvas){previewCanvas.width=canvas.width;previewCanvas.height=canvas.height;previewCanvas.getContext('2d').drawImage(canvas,0,0);}
     const png=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));const embedded=await out.embedPng(await png.arrayBuffer());
     const size=page.getViewport({scale:1});const target=out.addPage([size.width,size.height]);target.drawImage(embedded,{x:0,y:0,width:size.width,height:size.height});
     canvas.width=1;canvas.height=1;
    }
    const bytes=await out.save();const blob=new Blob([bytes],{type:'application/pdf'}),a=document.createElement('a'),u=URL.createObjectURL(blob);a.href=u;a.download=file.name.replace(/\\.pdf$/i,'')+'-dark-text.pdf';a.click();setTimeout(()=>URL.revokeObjectURL(u),1500);
    processedRef.current=true;setMessage('সব '+doc.numPages+'টি PDF পৃষ্ঠার লেখা গাঢ় করে নতুন PDF ডাউনলোড হয়েছে।');
   }else{renderImage();}
  }catch(e){setMessage('ফাইল প্রসেস করা যায়নি: '+(e?.message||'অজানা সমস্যা'));}
  finally{setBusy(false);}
 };
 const download=()=>{if(isPdf){setMessage('PDF-এর জন্য Apply চাপলেই গাঢ় করা PDF ডাউনলোড হবে।');return;}const canvas=canvasRef.current;if(!processedRef.current||!canvas?.width){setMessage('আগে Apply করুন।');return;}canvas.toBlob(blob=>{if(!blob)return;const a=document.createElement('a'),u=URL.createObjectURL(blob);a.href=u;a.download=(file?.name||'image').replace(/\\.[^.]+$/,'')+'-dark-text.png';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);},'image/png');};
 const reset=()=>{setFile(null);setUrl(old=>{if(old)URL.revokeObjectURL(old);return '';});setMessage('');processedRef.current=false;if(inputRef.current)inputRef.current.value='';};
 return <div className="pdf-editor">
  <div className="pdf-editor-heading"><div><span className="pdf-editor-kicker">IMAGE & PDF ENHANCEMENT</span><h2>Image / PDF Text Darkener</h2><p>ছবি অথবা PDF-এর হালকা ও রঙিন লেখাকে কালো ও গাঢ় করুন। PDF দিলে সব পৃষ্ঠা প্রসেস করে PDF হিসেবেই ডাউনলোড হবে।</p></div></div>
  <input ref={inputRef} type="file" accept="image/*,application/pdf,.pdf" hidden onChange={e=>load(e.target.files?.[0])}/>
  {!url?<button className="pdf-upload" style={{width:'100%'}} onClick={()=>inputRef.current?.click()}><UploadCloud size={28}/><b>ছবি অথবা PDF নির্বাচন করুন</b><span>JPG, PNG, WebP, PDF</span></button>:<div className="pdf-canvas-scroll" style={{maxHeight:'65vh',textAlign:'center'}}>{!isPdf&&<img ref={imageRef} src={url} onLoad={renderImage} alt="Original image preview" style={{display:'none'}}/>}<canvas ref={canvasRef} style={{maxWidth:'100%',height:'auto',background:'#fff'}}/>{isPdf&&<p style={{fontSize:13}}>PDF-এর প্রথম পৃষ্ঠার Preview — Apply করলে সব পৃষ্ঠা প্রসেস হবে।</p>}</div>}
  {url&&<><div className="pdf-toolbar"><button onClick={()=>inputRef.current?.click()}>Change file</button><button onClick={reset}>Clear</button></div>
   <div className="pdf-text-controls"><span>লেখা গাঢ় করার মাত্রা</span><input type="range" min="10" max="100" value={strength} onChange={e=>{setStrength(Number(e.target.value));processedRef.current=false;}} style={{flex:'1',minWidth:120}}/><b>{strength}%</b></div>
   <div className="pdf-text-controls"><span>Threshold</span><input type="range" min="150" max="255" value={threshold} onChange={e=>{setThreshold(Number(e.target.value));processedRef.current=false;}} style={{flex:'1',minWidth:120}}/><b>{threshold}</b></div>
   <div className="pdf-toolbar"><button className={mode==='black'?'chosen':''} onClick={()=>{setMode('black');processedRef.current=false;}}>রঙিন লেখা কালো করুন</button><button className={mode==='dark'?'chosen':''} onClick={()=>{setMode('dark');processedRef.current=false;}}>মূল রং রেখে গাঢ় করুন</button><button onClick={apply} disabled={busy}>{busy?<RefreshCw className="spin" size={14}/>:<RefreshCw size={14}/>} {busy?'Processing…':'Apply & Download'}</button>{!isPdf&&<button onClick={download}><Download size={14}/> Download PNG</button>}</div>
  </>}
  {message&&<div className="pdf-editor-message">{message}</div>}
  <p className="pdf-editor-note"><b>টিপস:</b> Strength ও Threshold বাড়িয়ে পরীক্ষা করুন। PDF-এ সব পৃষ্ঠা image হিসেবে প্রসেস হবে; তাই ফলাফল নতুন PDF হবে, তবে মূল PDF-এর selectable text আর searchable থাকবে না।</p>
 </div>;
}
