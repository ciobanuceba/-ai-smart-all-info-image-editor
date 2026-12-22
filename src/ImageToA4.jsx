import React,{useRef,useState} from 'react';
import {UploadCloud,Download,Trash2} from 'lucide-react';
import {PDFDocument} from 'pdf-lib';

export default function ImageToA4(){
 const [files,setFiles]=useState([]),[orientation,setOrientation]=useState('portrait'),[fit,setFit]=useState('contain'),[quality,setQuality]=useState(1),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
 const picker=useRef(null);
 const add=e=>{const chosen=Array.from(e.target.files||[]).filter(f=>f.type.startsWith('image/'));setFiles(chosen);setMessage(chosen.length?'':'JPG, PNG বা WebP ছবি নির্বাচন করুন।');};
 const remove=i=>setFiles(old=>old.filter((_,n)=>n!==i));
 const makePdf=async()=>{
  if(!files.length){setMessage('আগে ছবি নির্বাচন করুন।');return;}
  setBusy(true);setMessage('');
  try{
   const pdf=await PDFDocument.create(),W=orientation==='portrait'?595.28:841.89,H=orientation==='portrait'?841.89:595.28,margin=24;
   for(const f of files){
    const url=URL.createObjectURL(f);
    try{
     const img=new Image();await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=()=>reject(new Error(f.name+' ছবিটি খোলা যায়নি।'));img.src=url;});
     const canvas=document.createElement('canvas');canvas.width=img.naturalWidth;canvas.height=img.naturalHeight;
     const ctx=canvas.getContext('2d',{alpha:false});ctx.fillStyle='#ffffff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0);
     const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',quality));if(!blob)throw new Error('ছবি প্রসেস করা যায়নি।');
     const embedded=await pdf.embedJpg(await blob.arrayBuffer()),maxW=W-margin*2,maxH=H-margin*2;
     const scale=fit==='fill'?Math.max(maxW/embedded.width,maxH/embedded.height):Math.min(maxW/embedded.width,maxH/embedded.height);
     const dw=embedded.width*scale,dh=embedded.height*scale,page=pdf.addPage([W,H]);
     page.drawImage(embedded,{x:(W-dw)/2,y:(H-dh)/2,width:dw,height:dh});
    }finally{URL.revokeObjectURL(url);}
   }
   const bytes=await pdf.save(),out=new Blob([bytes],{type:'application/pdf'}),url=URL.createObjectURL(out),a=document.createElement('a');a.href=url;a.download='images-A4.pdf';a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);
   setMessage(files.length+'টি ছবি A4 '+(orientation==='portrait'?'Portrait':'Landscape')+' PDF হিসেবে তৈরি হয়েছে।');
  }catch(e){setMessage(e.message||'PDF তৈরি করা যায়নি।');}finally{setBusy(false);}
 };
 return <div className="pdf-editor">
  <div className="pdf-editor-heading"><div><span className="pdf-editor-kicker">IMAGE PAGE SIZE</span><h2>Image to A4 PDF</h2><p>যেকোনো ছবি A4 কাগজের মাপে PDF করুন। একাধিক ছবি দিলে প্রতিটি ছবি আলাদা A4 পৃষ্ঠায় থাকবে।</p></div></div>
  <input ref={picker} type="file" accept="image/*" multiple hidden onChange={add}/>
  <button className="pdf-upload" style={{width:'100%'}} onClick={()=>picker.current?.click()}><UploadCloud size={28}/><b>ছবি নির্বাচন করুন</b><span>JPG, PNG, WebP · একাধিক ছবি দেওয়া যাবে</span></button>
  {files.length>0&&<div className="file-list">{files.map((f,i)=><div className="file-row" key={i}><span>{f.name}</span><small>{(f.size/1024/1024).toFixed(2)} MB</small><button className="remove" onClick={()=>remove(i)}><Trash2 size={15}/></button></div>)}</div>}
  <div className="pdf-text-controls"><span>A4 Layout</span><select value={orientation} onChange={e=>setOrientation(e.target.value)}><option value="portrait">Portrait (উঁচু)</option><option value="landscape">Landscape (চওড়া)</option></select></div>
  <div className="pdf-text-controls"><span>ছবি বসানোর ধরন</span><select value={fit} onChange={e=>setFit(e.target.value)}><option value="contain">Fit — পুরো ছবি থাকবে</option><option value="fill">Fill — পৃষ্ঠা ভরবে, কিছু অংশ কাটতে পারে</option></select></div>
  <div className="pdf-text-controls"><span>Image quality</span><select value={quality} onChange={e=>setQuality(Number(e.target.value))}><option value="1">High</option><option value="0.85">Balanced</option><option value="0.7">Smaller file</option></select></div>
  <div className="pdf-toolbar"><button onClick={makePdf} disabled={busy}><Download size={15}/>{busy?'PDF তৈরি হচ্ছে…':'Download A4 PDF'}</button><button onClick={()=>{setFiles([]);setMessage('');if(picker.current)picker.current.value='';}}>Clear all</button></div>
  {message&&<div className="pdf-editor-message">{message}</div>}
  <p className="pdf-editor-note"><b>নোট:</b> Fit দিলে ছবির কোনো অংশ কাটবে না, তবে পাশে বা ওপরে-নিচে সাদা জায়গা থাকতে পারে। Fill দিলে A4 পৃষ্ঠা ভরবে, কিন্তু ছবির কিছু অংশ কেটে যেতে পারে।</p>
 </div>;
}
