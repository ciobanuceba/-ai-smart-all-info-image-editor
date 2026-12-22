import React,{useState} from 'react';

export default function ImageJoinEditor(){
 const [files,setFiles]=useState([]),[direction,setDirection]=useState('vertical'),[gap,setGap]=useState(12),[background,setBackground]=useState('#ffffff'),[crop,setCrop]=useState({top:0,right:0,bottom:0,left:0}),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const [preview,setPreview]=useState('');
 const loadImage=file=>new Promise((resolve,reject)=>{const img=new Image();const url=URL.createObjectURL(file);img.onload=()=>{URL.revokeObjectURL(url);resolve(img)};img.onerror=()=>{URL.revokeObjectURL(url);reject(new Error('একটি ছবি খোলা যায়নি।'))};img.src=url});
 const exportImage=async(type)=>{
  if(!files.length){setMessage('আগে এক বা একাধিক ছবি নির্বাচন করুন।');return}
  setBusy(true);setMessage('');
  try{
   const imgs=await Promise.all(files.map(loadImage));
   const prepared=imgs.map(img=>{const sx=img.naturalWidth*crop.left/100,sy=img.naturalHeight*crop.top/100,sw=img.naturalWidth*(1-(crop.left+crop.right)/100),sh=img.naturalHeight*(1-(crop.top+crop.bottom)/100);if(sw<1||sh<1)throw new Error('Crop-এর পরিমাণ কমান।');return {img,sx,sy,sw,sh,w:sw,h:sh}});
   const maxW=Math.max(...prepared.map(x=>x.w)),maxH=Math.max(...prepared.map(x=>x.h));
   const width=direction==='vertical'?maxW:prepared.reduce((s,x)=>s+x.w,0)+gap*(prepared.length-1);
   const height=direction==='vertical'?prepared.reduce((s,x)=>s+x.h,0)+gap*(prepared.length-1):maxH;
   const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(width));canvas.height=Math.max(1,Math.round(height));
   const ctx=canvas.getContext('2d');ctx.fillStyle=background;ctx.fillRect(0,0,canvas.width,canvas.height);
   let offset=0;for(const item of prepared){const x=direction==='vertical'?(width-item.w)/2:offset;const y=direction==='vertical'?offset:(height-item.h)/2;ctx.drawImage(item.img,item.sx,item.sy,item.sw,item.sh,x,y,item.w,item.h);offset+=(direction==='vertical'?item.h:item.w)+gap}
   const blob=await new Promise(resolve=>canvas.toBlob(resolve,type==='jpg'?'image/jpeg':'image/png',.94));if(!blob)throw new Error('ছবি তৈরি করা যায়নি।');
   const url=URL.createObjectURL(blob);setPreview(old=>{if(old)URL.revokeObjectURL(old);return url});
   const a=document.createElement('a');a.href=url;a.download='joined-images.'+(type==='jpg'?'jpg':'png');a.click();setMessage('ছবি একত্র করে '+type.toUpperCase()+' ফাইল ডাউনলোড করা হয়েছে।');
  }catch(e){setMessage(e.message||'কাজটি করা যায়নি।')}finally{setBusy(false)}
 };
 const field={display:'grid',gap:6,fontSize:12,color:'#cbd6e7'};
 const btn={padding:'10px 13px',border:'1px solid #52678a',borderRadius:8,background:'#202e48',color:'#fff',fontWeight:600};
 return <div style={{color:'#e9eef8'}}>
  <div style={{marginBottom:16}}><span style={{color:'#9a91ff',fontSize:10,fontWeight:700,letterSpacing:1.4}}>NEW IMAGE WORKSPACE</span><h2 style={{margin:'7px 0'}}>Image Join & Crop Editor</h2><p style={{color:'#91a2b9',fontSize:13,margin:0}}>একাধিক ছবি জোড়া লাগান, চারপাশ crop করুন এবং JPG / PNG হিসেবে ডাউনলোড করুন।</p></div>
  <label style={{...field,border:'1px dashed #64799b',borderRadius:12,padding:22,textAlign:'center',cursor:'pointer'}}><b>ছবি নির্বাচন করুন</b><span>একাধিক JPG, PNG বা WebP ছবি দেওয়া যাবে</span><input type="file" accept="image/*" multiple onChange={e=>{setFiles(Array.from(e.target.files||[]));setMessage('');setPreview('')}} style={{maxWidth:'100%'}}/></label>
  {files.length>0&&<div style={{marginTop:12,display:'grid',gap:7}}>{files.map((f,i)=><div key={i} style={{display:'flex',alignItems:'center',gap:8,padding:9,background:'#0d1828',borderRadius:8,fontSize:12}}><span style={{flex:1,overflowWrap:'anywhere'}}>{i+1}. {f.name}</span><button style={btn} onClick={()=>setFiles(old=>old.filter((_,n)=>n!==i))}>বাদ দিন</button></div>)}</div>}
  <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(145px,1fr))',gap:12,marginTop:18}}>
   <label style={field}>ছবি সাজানোর দিক<select value={direction} onChange={e=>setDirection(e.target.value)} style={btn}><option value="vertical">উপর থেকে নিচে</option><option value="horizontal">পাশাপাশি</option></select></label>
   <label style={field}>ছবির মাঝের ফাঁকা জায়গা: {gap}px<input type="range" min="0" max="80" value={gap} onChange={e=>setGap(Number(e.target.value))}/></label>
   <label style={field}>Background রং<input type="color" value={background} onChange={e=>setBackground(e.target.value)} style={{width:55,height:38}}/></label>
  </div>
  <div style={{marginTop:18,padding:13,border:'1px solid #30435f',borderRadius:10}}><b style={{fontSize:13}}>Crop — চারপাশ কেটে বাদ দিন</b><div style={{display:'grid',gridTemplateColumns:'repeat(2,minmax(0,1fr))',gap:12,marginTop:12}}>{[['top','উপর'],['right','ডান'],['bottom','নিচ'],['left','বাম']].map(([k,label])=><label key={k} style={field}>{label}: {crop[k]}%<input type="range" min="0" max="45" value={crop[k]} onChange={e=>setCrop(old=>({...old,[k]:Number(e.target.value)}))}/></label>)}</div><button style={{...btn,marginTop:12}} onClick={()=>setCrop({top:0,right:0,bottom:0,left:0})}>Crop Reset</button><small style={{display:'block',color:'#8fa0b7',marginTop:8}}>Crop মান সব নির্বাচিত ছবির চারপাশে প্রয়োগ হবে।</small></div>
  <div style={{display:'flex',gap:9,flexWrap:'wrap',marginTop:18}}><button style={{...btn,background:'#6559d9',border:0}} disabled={busy||!files.length} onClick={()=>exportImage('jpg')}>{busy?'তৈরি হচ্ছে…':'Download JPG'}</button><button style={btn} disabled={busy||!files.length} onClick={()=>exportImage('png')}>Download PNG</button><button style={btn} onClick={()=>{setFiles([]);setCrop({top:0,right:0,bottom:0,left:0});setMessage('');setPreview('')}}>সব Clear</button></div>
  {message&&<p role="status" style={{padding:11,background:'#17283a',borderRadius:8,color:'#bfead9',fontSize:13}}>{message}</p>}
  {preview&&<div style={{marginTop:15}}><b>সর্বশেষ তৈরি ছবি</b><img src={preview} alt="Joined image preview" style={{display:'block',maxWidth:'100%',maxHeight:480,objectFit:'contain',marginTop:9,borderRadius:8,background:'#fff'}}/></div>}
 </div>
}
