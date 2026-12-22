import React, { useRef, useState } from 'react';
import { Files, Scissors, FileImage, FileText, Download, UploadCloud, ShieldCheck, Menu, X, Sparkles, Settings, CheckCircle2, RefreshCw, ScanText, Trash2 } from 'lucide-react';
import { PDFDocument } from 'pdf-lib';
import JSZip from 'jszip';
import { createWorker } from 'tesseract.js';
import PdfEditor from './PdfEditor.jsx';
import ImageJoinEditor from './ImageJoinEditor.jsx';
import ImageTextDarkener from './ImageTextDarkener.jsx';
import ImageToA4 from './ImageToA4.jsx';
import BackgroundRemover from './BackgroundRemover.jsx';

const tools = [
 {id:'merge',name:'Merge PDF',desc:'Combine several PDF files into one document.',icon:Files,tag:'POPULAR'},
 {id:'split',name:'Split PDF',desc:'Extract a page or a page range from a PDF.',icon:Scissors,tag:'PDF TOOL'},
 {id:'stack2',name:'2-Page Combine (Top–Bottom)',desc:'Place two PDF pages together on one tall page for joint viewing and editing.',icon:Files,tag:'NEW TOOL'},
 {id:'image',name:'Image converter',desc:'Convert common images into PNG or JPEG.',icon:FileImage,tag:'IMAGE TOOL'},
 {id:'ocr',name:'Image to text (OCR)',desc:'Recognize text in a photo or scanned image.',icon:ScanText,tag:'SMART TOOL'},
 {id:'info',name:'PDF information',desc:'Check page count and document details.',icon:FileText,tag:'PDF TOOL'},
 {id:'imagepdf',name:'Image to PDF',desc:'Turn one or more images into a PDF document.',icon:FileImage,tag:'CONVERT'},
 {id:'rotate',name:'Rotate PDF',desc:'Rotate every page in a PDF by 90 degrees.',icon:RefreshCw,tag:'PDF TOOL'},
 {id:'imagejoin',name:'Image Join & Crop Editor',desc:'Join multiple images, crop edges and export JPG or PNG.',icon:FileImage,tag:'NEW TOOL'},
 {id:'darktext',name:'Image Text Darkener',desc:'Make faded or colored text darker and near-black in an image.',icon:Sparkles,tag:'NEW TOOL'},
 {id:'a4image',name:'Image to A4 PDF',desc:'Resize any image to an A4 page and download as PDF.',icon:FileImage,tag:'NEW TOOL'},
 {id:'bgremove',name:'Background Remover',desc:'Remove a plain image background and export a transparent PNG.',icon:Scissors,tag:'NEW TOOL'},
 {id:'pdfedit',name:'PDF Editor',desc:'Preview pages, cover areas, add text and images, then download.',icon:FileText,tag:'PDF EDITOR'}
];
function formatReceiptOcr(raw) {
 const digitMap = {'০':'0','১':'1','২':'2','৩':'3','৪':'4','৫':'5','৬':'6','৭':'7','৮':'8','৯':'9'};
 const text = String(raw || '').replace(/[০-৯]/g, d => digitMap[d]).replace(/\r/g,'');
 const lines = text.split('\n').map(s => s.replace(/[ \t]+/g,' ').trim()).filter(Boolean);
 if (!/সেন্ড\s*মানি|send\s*money|ট্রানজেকশন|transaction|পরিমাণ|সর্বমোট|প্রাপককে|খরচ|চার্জ/i.test(text)) return lines.join('\n');
 const get = (re) => {
  for (let i=0;i<lines.length;i++) {
   if (!re.test(lines[i])) continue;
   let value = lines[i].replace(re,'').replace(/^[\s:：\-–—]+/,'').trim();
   if (!value && lines[i+1] && !/(পরিমাণ|amount|খরচ|চার্জ|fee|charge|ট্রানজেকশন|transaction|সময়|সময়|time|date|সর্বমোট|মোট|total|প্রাপক|recipient)/i.test(lines[i+1])) value=lines[i+1].trim();
   return value;
  }
  return '';
 };
 const headerLine = lines.find(s => /সেন্ড\s*মানি|send\s*money/i.test(s)) || '';
 const phone = lines.find(s => /^\+?[\d][\d\s-]{7,}$/.test(s)) || '';
 const amount = get(/.*?(?:পরিমাণ|amount)\s*/i);
 const fee = get(/.*?(?:খরচ|চার্জ|fee|charge)\s*/i);
 const trx = get(/.*?(?:ট্রানজেকশন\s*আইডি|transaction\s*id|trx\s*id)\s*/i);
 const time = get(/.*?(?:সময়|সময়|time|date)\s*/i);
 const total = get(/.*?(?:সর্বমোট|মোট|total)\s*/i);
 const recipient = /প্রাপককে জানান|প্রাপক|recipient/i.test(text);
 const message = /মেসেজ|message/i.test(text);
 const cleanValue = s => s.replace(/[|[\]{}<>]/g,'').replace(/\s+/g,' ').trim();
 const output = ['সেন্ড মানি সফল'];
 if (phone) output.push(cleanValue(phone));
 if (amount) output.push('পরিমাণ: '+cleanValue(amount));
 if (fee) output.push('খরচ: '+cleanValue(fee));
 if (trx) output.push('ট্রানজেকশন আইডি: '+cleanValue(trx));
 if (time) output.push('সময়: '+cleanValue(time));
 if (total) output.push('সর্বমোট: '+cleanValue(total));
 if (recipient) output.push('প্রাপককে জানান');
 if (message) output.push('মেসেজ');
 return output.join('\n');
}
function AdminLogin(){return <main style={{minHeight:'100vh',display:'grid',placeItems:'center',padding:20,background:'#0c1422',color:'#eef'}}><section style={{width:'min(100%,420px)',padding:28,background:'#111d2e',border:'1px solid #30415c',borderRadius:16}}><a href='/' style={{color:'#a9a0ff'}}>← Back to tools</a><h1>Admin login</h1><p>Admin access is being connected securely. Please do not enter a real password yet.</p><label>Email<input type='email' placeholder='Admin email' style={{display:'block',width:'100%',padding:12,margin:'8px 0 18px'}} /></label><label>Password<input type='password' placeholder='Password' style={{display:'block',width:'100%',padding:12,margin:'8px 0 18px'}} /></label><button type='button' onClick={()=>alert('Secure admin authentication is not active yet.')} style={{width:'100%',padding:12,background:'#8178ef',color:'white',border:0,borderRadius:8}}>Sign in</button></section></main>;}
export default function App(){
 if((window.location.pathname.endsWith('/')?window.location.pathname.slice(0,-1):window.location.pathname)==='/admin') return <AdminLogin/>;
 const [active,setActive]=useState('merge'),[files,setFiles]=useState([]),[busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[mobile,setMobile]=useState(false),[pageRange,setPageRange]=useState('1'),[ocrText,setOcrText]=useState('');
 const picker=useRef(null);
 const current=tools.find(t=>t.id===active)||tools[0];
 const choose=e=>{setFiles(Array.from(e.target.files||[]));setNotice('');setOcrText('');};
 const download=(blob,name)=>{const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
 const reset=()=>{setFiles([]);setNotice('');setOcrText('');if(picker.current)picker.current.value='';};
 const process=async()=>{
  if(!files.length){setNotice('আগে আপনার ডিভাইস থেকে ফাইল নির্বাচন করুন।');return;}
  setBusy(true);setNotice('');setOcrText('');
  try{
   if(active==='merge'){
    if(files.length<2)throw new Error('Merge করতে কমপক্ষে ২টি PDF নির্বাচন করুন।');
    const out=await PDFDocument.create();
    for(const f of files){const doc=await PDFDocument.load(await f.arrayBuffer());const pages=await out.copyPages(doc,doc.getPageIndices());pages.forEach(p=>out.addPage(p));}
    download(new Blob([await out.save()],{type:'application/pdf'}),'merged-document.pdf');setNotice('PDF সফলভাবে একত্র করা হয়েছে।');
   }else if(active==='split'){
    const doc=await PDFDocument.load(await files[0].arrayBuffer());const total=doc.getPageCount();
    const selected=new Set();
    for(const part of pageRange.split(',')){const [a,b]=part.trim().split('-').map(Number);if(!Number.isInteger(a)||a<1||a>total)throw new Error('Page range ঠিক নয়। মোট পৃষ্ঠা: '+total);const end=b===undefined?a:b;if(!Number.isInteger(end)||end<a||end>total)throw new Error('Page range ঠিক নয়। মোট পৃষ্ঠা: '+total);for(let p=a;p<=end;p++)selected.add(p-1);}
    if(!selected.size)throw new Error('যে পৃষ্ঠা বের করতে চান তা লিখুন, যেমন 1-3,5।');
    const zip=new JSZip();let index=1;
    for(const page of [...selected].sort((a,b)=>a-b)){const out=await PDFDocument.create();const [copy]=await out.copyPages(doc,[page]);out.addPage(copy);zip.file('page-'+(page+1)+'.pdf',await out.save());index++;}
    download(await zip.generateAsync({type:'blob'}),'split-pages.zip');setNotice('নির্বাচিত '+selected.size+'টি পৃষ্ঠা ZIP ফাইলে ডাউনলোড হয়েছে।');
   }else if(active==='stack2'){
    const sourceBytes=await files[0].arrayBuffer();
    const source=await PDFDocument.load(sourceBytes);
    const requested=pageRange.split(',').map(v=>Number(v.trim()));
    if(requested.length!==2||requested.some(n=>!Number.isInteger(n)||n<1||n>source.getPageCount())||requested[0]===requested[1]) throw new Error('দুটি আলাদা পৃষ্ঠা লিখুন, যেমন 1,2। মোট পৃষ্ঠা: '+source.getPageCount());
    const out=await PDFDocument.create();
    const embedded=await out.embedPdf(sourceBytes,requested.map(n=>n-1));
    const widths=embedded.map(p=>p.width), heights=embedded.map(p=>p.height);
    const pageWidth=Math.max(...widths);
    const scaledHeights=embedded.map((p,i)=>p.height*(pageWidth/widths[i]));
    const pageHeight=scaledHeights.reduce((a,b)=>a+b,0);
    const target=out.addPage([pageWidth,pageHeight]);
    let y=pageHeight;
    embedded.forEach((p,i)=>{const h=scaledHeights[i];y-=h;target.drawPage(p,{x:0,y,width:pageWidth,height:h});});
    download(new Blob([await out.save()],{type:'application/pdf'}),'two-pages-top-bottom.pdf');
    setNotice('Page '+requested[0]+' উপরে এবং Page '+requested[1]+' নিচে রেখে একটি লম্বা PDF তৈরি হয়েছে। এটি PDF Editor-এ খুলে একসঙ্গে সম্পাদনা করতে পারবেন।');
   }else if(active==='image'){
    const f=files[0],img=new Image(),url=URL.createObjectURL(f);
    await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=()=>reject(new Error('এই image খোলা যাচ্ছে না।'));img.src=url;});
    const canvas=document.createElement('canvas');canvas.width=img.naturalWidth;canvas.height=img.naturalHeight;canvas.getContext('2d').drawImage(img,0,0);
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));if(!blob)throw new Error('Image convert করা যায়নি।');
    download(blob,(f.name.replace(/\.[^.]+$/,'')||'image')+'.png');URL.revokeObjectURL(url);setNotice('PNG image তৈরি হয়েছে।');
   }else if(active==='imagepdf'){
    const out=await PDFDocument.create();
    for(const f of files){
     if(!['image/png','image/jpeg','image/jpg'].includes(f.type.toLowerCase()))throw new Error('শুধু JPG বা PNG ফাইল দিন।');
     const url=URL.createObjectURL(f);
     try{
      const source=new Image();
      await new Promise((resolve,reject)=>{source.onload=resolve;source.onerror=()=>reject(new Error('একটি ছবি খোলা যাচ্ছে না।'));source.src=url;});
      const canvas=document.createElement('canvas');
      canvas.width=source.naturalWidth;canvas.height=source.naturalHeight;
      const ctx=canvas.getContext('2d',{alpha:false});
      ctx.fillStyle='#ffffff';ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(source,0,0,canvas.width,canvas.height);
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',1));
      if(!blob)throw new Error('ছবি PDF-এ যোগ করা যায়নি।');
      const img=await out.embedJpg(await blob.arrayBuffer());
      const page=out.addPage([img.width,img.height]);
      page.drawRectangle({x:0,y:0,width:img.width,height:img.height,color:{type:'RGB',red:1,green:1,blue:1}});
      page.drawImage(img,{x:0,y:0,width:img.width,height:img.height});
     }finally{URL.revokeObjectURL(url);}
    }
    download(new Blob([await out.save({useObjectStreams:false})],{type:'application/pdf'}),'images-to-pdf.pdf');setNotice('ছবিগুলো সাদা ব্যাকগ্রাউন্ডে পরিষ্কারভাবে PDF করা হয়েছে।');
   }else if(active==='rotate'){
    const doc=await PDFDocument.load(await files[0].arrayBuffer());
    doc.getPages().forEach(p=>p.setRotation({angle:(p.getRotation().angle+90)%360}));
    download(new Blob([await doc.save()],{type:'application/pdf'}),'rotated-document.pdf');setNotice('PDF পৃষ্ঠাগুলো ৯০ ডিগ্রি ঘোরানো হয়েছে।');
   }else if(active==='ocr'){
    const worker=await createWorker('ben+eng');try{const result=await worker.recognize(files[0]);setOcrText(result.data.text||'কোনো লেখা পাওয়া যায়নি।');setNotice('ছবির লেখা OCR দিয়ে পড়া হয়েছে। ফলাফলে OCR ভুল থাকতে পারে—মূল লেখার সঙ্গে মিলিয়ে নিন।')}finally{await worker.terminate();}
   }else{
    const doc=await PDFDocument.load(await files[0].arrayBuffer());setNotice('PDF ঠিকভাবে খোলা হয়েছে। মোট পৃষ্ঠা: '+doc.getPageCount());
   }
  }catch(e){setNotice(e.message||'ফাইলটি প্রসেস করা যায়নি। অন্য ফাইল দিয়ে চেষ্টা করুন।');}
  finally{setBusy(false);}
 };
 const accept=active==='image'||active==='ocr'||active==='imagepdf'?'image/*':'.pdf,application/pdf';
 return <div className="app">
  <aside className={mobile?'sidebar open':'sidebar'}>
   <div className="brand"><div className="brand-mark"><Sparkles size={21}/></div><div><b>AI SMART</b><small>ALL INFO EDITOR</small></div><button className="close mobile-only" onClick={()=>setMobile(false)}><X/></button></div>
   <div className="nav-label">WORKSPACE</div><button className="nav active"><Files size={18}/> PDF & Image tools</button><button className="nav" onClick={()=>setNotice('User accounts and private cloud storage are not enabled yet. Your files are currently processed in this browser.')}><ShieldCheck size={18}/> My account</button><a className="nav" href="/admin" style={{textDecoration:'none'}}><Settings size={18}/> Admin login</a>
   <div className="side-bottom"><div className="secure"><ShieldCheck size={18}/><span><b>Private processing</b><small>In this version, files are processed locally in your browser.</small></span></div><small className="version">VERSION 1.1 · BETA</small></div>
  </aside>
  {mobile&&<div className="scrim" onClick={()=>setMobile(false)}/>}
  <main className="main"><header><button className="menu mobile-only" onClick={()=>setMobile(true)}><Menu/></button><div className="crumb">Workspace <span>/</span> PDF & Image tools</div><div className="header-right"><a className="admin-link" href="/admin">Admin Login</a><span className="status-dot"/> Tools ready <div className="avatar">AI</div></div></header>
   <section className="hero"><div className="eyebrow"><Sparkles size={14}/> YOUR ALL-IN-ONE DOCUMENT WORKSPACE</div><h1>Make files work <em>smarter.</em></h1><p>Merge PDFs, extract pages, convert images and recognize text in one simple workspace.</p></section>
   <section className="tool-grid">{tools.map(t=><button key={t.id} className={'tool-card '+(active===t.id?'selected':'')} onClick={()=>{setActive(t.id);reset();}}><div className="tool-top"><span className="tool-icon"><t.icon size={21}/></span><span className="tag">{t.tag}</span></div><b>{t.name}</b><p>{t.desc}</p></button>)}</section>
   <section className="workspace">{active==='pdfedit'?<PdfEditor/>:active==='imagejoin'?<ImageJoinEditor/>:active==='darktext'?<ImageTextDarkener/>:active==='a4image'?<ImageToA4/>:active==='bgremove'?<BackgroundRemover/>:<><div className="work-title"><div><span className="eyebrow">SELECTED TOOL</span><h2>{current.name}</h2><p>{current.desc}</p></div><span className="ready"><CheckCircle2 size={15}/> Ready</span></div>
    <div className="dropzone" onClick={()=>picker.current?.click()}><input ref={picker} type="file" accept={accept} multiple={active==='merge'||active==='imagepdf'} onChange={choose} hidden/><div className="upload-icon"><UploadCloud size={26}/></div><b>Choose {active==='merge'?'PDF files':active==='image'||active==='ocr'?'an image':active==='imagepdf'?'image files':'a PDF file'}</b><p>Tap to browse files on your device</p><span className="file-limit">{active==='merge'?'Select two or more PDF files':active==='image'||active==='ocr'||active==='imagepdf'?'JPG and PNG images':'PDF documents supported'}</span></div>
    {files.length>0&&<div className="file-list">{files.map((f,i)=><div className="file-row" key={i}><FileText size={18}/><span>{f.name}</span><small>{(f.size/1024/1024).toFixed(2)} MB</small><button className="remove" onClick={()=>setFiles(old=>old.filter((_,n)=>n!==i))}><Trash2 size={15}/></button></div>)}</div>}
    {active==='stack2'&&<label className="range-field">যে দুটি পৃষ্ঠা একসঙ্গে বসাবেন <input value={pageRange} onChange={e=>setPageRange(e.target.value)} placeholder="Example: 1,2"/><small>দুটি আলাদা পৃষ্ঠা কমা দিয়ে লিখুন। যেমন 1,2 — Page 1 উপরে, Page 2 নিচে থাকবে।</small></label>}
    {active==='split'&&<label className="range-field">Pages to extract <input value={pageRange} onChange={e=>setPageRange(e.target.value)} placeholder="Example: 1-3,5,8-10"/><small>কমা দিয়ে আলাদা পৃষ্ঠা, অথবা 1-3 এর মতো range লিখুন।</small></label>}
    <div className="actions"><button className="primary" onClick={process} disabled={busy}>{busy?<RefreshCw className="spin" size={17}/>:<Download size={17}/>} {busy?'Processing…':active==='info'?'Read PDF details':active==='ocr'?'Recognize text':active==='stack2'?'Combine two pages':'Process & download'}</button><button className="secondary" onClick={reset}>Clear</button></div>
    {notice&&<div className="notice">{notice}</div>}
    {ocrText&&<div className="ocr-result"><div className="result-head"><b>হুবহু OCR Result — বাংলা / English</b><div style={{display:'flex',gap:8,flexWrap:'wrap'}}><button className="secondary" onClick={async()=>{try{await navigator.clipboard.writeText(ocrText);setNotice('OCR-এ পাওয়া লেখা অপরিবর্তিতভাবে কপি হয়েছে।');}catch{const box=document.querySelector('.ocr-result textarea');if(box){box.focus();box.select();setNotice('লেখা সিলেক্ট করা হয়েছে—Copy চাপুন।');}}}}>Copy text</button></div></div><textarea value={ocrText} onChange={e=>setOcrText(e.target.value)} rows={8}/><small>OCR-এ ভুল থাকলে এখানে ঠিক করে তারপর Copy করুন।</small></div>}
   </> }</section>
   <footer><span>© 2026 AI Smart All Info</span><span>Simple document tools for everyone</span></footer>
  </main>
 </div>;
}
