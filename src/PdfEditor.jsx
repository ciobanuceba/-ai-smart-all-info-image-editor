import React, { useEffect, useMemo, useRef, useState } from 'react';
import { PDFDocument } from 'pdf-lib';
import JSZip from 'jszip';
import { recognize } from 'tesseract.js';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { UploadCloud, MousePointer2, Eraser, Type, ImagePlus, Copy, ClipboardPaste, Trash2, Undo2, Download, ChevronLeft, ChevronRight, ZoomIn, ZoomOut } from 'lucide-react';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

const uid = () => Math.random().toString(36).slice(2, 10);
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const adjustCoverColor = (hex, tone = 100) => {
  const value = String(hex || '#ffffff').replace('#', '');
  const factor = clamp(Number(tone) || 100, 50, 150) / 100;
  const channels = [0, 2, 4].map(i => clamp(Math.round(parseInt(value.slice(i, i + 2), 16) * factor), 0, 255));
  return '#' + channels.map(v => v.toString(16).padStart(2, '0')).join('');
};

function PdfPageThumbnail({ pdfDoc, pageNumber, onSelect }) {
  const canvasRef = useRef(null);
  useEffect(() => {
    let live = true;
    const render = async () => {
      if (!pdfDoc || !canvasRef.current) return;
      try {
        const page = await pdfDoc.getPage(pageNumber);
        const base = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: Math.min(0.42, 340 / base.width) });
        const canvas = canvasRef.current;
        const ratio = Math.min(2, window.devicePixelRatio || 1);
        canvas.width = Math.ceil(viewport.width * ratio);
        canvas.height = Math.ceil(viewport.height * ratio);
        canvas.style.width = viewport.width + 'px';
        canvas.style.height = viewport.height + 'px';
        await page.render({ canvasContext: canvas.getContext('2d', { alpha: false }), viewport, transform: [ratio, 0, 0, ratio, 0, 0], intent: 'display' }).promise;
      } catch (err) { if (live && canvasRef.current) { const ctx = canvasRef.current.getContext('2d'); if (ctx) { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, 340, 440); ctx.fillStyle = '#b91c1c'; ctx.fillText('Preview unavailable', 12, 24); } } }
    };
    render();
    return () => { live = false; };
  }, [pdfDoc, pageNumber]);
  return <button type='button' onClick={() => onSelect(pageNumber)} style={{display:'flex',flexDirection:'column',alignItems:'center',gap:7,padding:8,border:'2px solid #796df2',borderRadius:10,background:'#fff',color:'#222',maxWidth:'100%',cursor:'pointer'}}><canvas ref={canvasRef} style={{display:'block',maxWidth:'100%',height:'auto'}}/><span style={{fontSize:12,fontWeight:700}}>Page {pageNumber} · Edit</span></button>;
}
export default function PdfEditor() {
  const [file, setFile] = useState(null);
  const [pdfBytes, setPdfBytes] = useState(null);
  const [pdfDoc, setPdfDoc] = useState(null);
  const [pageCount, setPageCount] = useState(0);
  const [showAllPages, setShowAllPages] = useState(false);
  const [page, setPage] = useState(1);
  const [scale, setScale] = useState(1);
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });
  const [tool, setTool] = useState('select');
  const [items, setItems] = useState([]);
  const [history, setHistory] = useState([]);
  const [redoHistory, setRedoHistory] = useState([]);
  const [selected, setSelected] = useState(null);
  const [textValue, setTextValue] = useState('');
  const [fontSize, setFontSize] = useState(18);
  const [textColor, setTextColor] = useState('#111111');
  const [textBold, setTextBold] = useState(false);
  const [textItalic, setTextItalic] = useState(false);
  const [textUnderline, setTextUnderline] = useState(false);
  const [textFont, setTextFont] = useState('Arial');
  const [textShape, setTextShape] = useState('straight');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [downloadUrl, setDownloadUrl] = useState('');
  const [downloadName, setDownloadName] = useState('edited.pdf');
  const [editedPdfBytes, setEditedPdfBytes] = useState(null);
  const [cropMargins, setCropMargins] = useState({ left: 0, top: 0, right: 0, bottom: 0 });
  const [drag, setDrag] = useState(null);
  const [clipboard, setClipboard] = useState(null);
  const [originalTextItems, setOriginalTextItems] = useState([]);
  const [originalSelected, setOriginalSelected] = useState(null);
  const [originalTextValue, setOriginalTextValue] = useState('');
  const [originalTextColor, setOriginalTextColor] = useState('#d11f35');
  const [originalCoverColor, setOriginalCoverColor] = useState('#ffffff');
  const [originalCoverTone, setOriginalCoverTone] = useState(100);
  const [originalFontSize, setOriginalFontSize] = useState(12);
  const [originalTextBold, setOriginalTextBold] = useState(true);
  const [ocrBusy, setOcrBusy] = useState(false);
  const [ocrText, setOcrText] = useState('');
  const canvasRef = useRef(null);
  const nextCanvasRef = useRef(null);
  const wrapRef = useRef(null);
  const scrollRef = useRef(null);
  const activePointers = useRef(new Map());
  const pinchState = useRef(null);
  const inputRef = useRef(null);
  const imageRef = useRef(null);
  const signatureCanvasRef = useRef(null);
  const signatureDrawing = useRef(false);
  const [showSignaturePad, setShowSignaturePad] = useState(false);
  const pageSize = useRef({ width: 612, height: 792 });
  const pageItems = useMemo(() => items.filter(x => x.page === page), [items, page]);

  useEffect(() => {
    let live = true;
    async function render() {
      if (!pdfDoc || !canvasRef.current) return;
      try {
        const pdfPage = await pdfDoc.getPage(page);
        const viewport = pdfPage.getViewport({ scale });
        pageSize.current = { width: viewport.width / scale, height: viewport.height / scale };
        const canvas = canvasRef.current;
        const ctx = canvas.getContext('2d', { alpha: false });
        // Render above the display size so text stays sharp on high-DPI phones.
        const outputScale = Math.min(3, Math.max(2, window.devicePixelRatio || 1));
        canvas.width = Math.ceil(viewport.width * outputScale);
        canvas.height = Math.ceil(viewport.height * outputScale);
        canvas.style.width = viewport.width + 'px';
        canvas.style.height = viewport.height + 'px';
        ctx.imageSmoothingEnabled = true;
        await pdfPage.render({
          canvasContext: ctx,
          viewport,
          transform: [outputScale, 0, 0, outputScale, 0, 0],
          intent: 'display'
        }).promise;
        const textContent = await pdfPage.getTextContent();
        const selectableText = textContent.items
          .filter(item => typeof item.str === 'string' && item.str.trim() && item.transform)
          .map((item, index) => {
            const tx = pdfjsLib.Util.transform(viewport.transform, item.transform);
            const textHeight = Math.max(6, Math.hypot(tx[2], tx[3]));
            const left = tx[4];
            const top = tx[5] - textHeight;
            const textWidth = Math.max(5, item.width * scale);
            return {
              id: 'pdf-text-' + page + '-' + index,
              text: item.str,
              x: clamp(left / viewport.width, 0, 1),
              y: clamp(top / viewport.height, 0, 1),
              w: clamp(textWidth / viewport.width, 0.006, 1),
              h: clamp(textHeight / viewport.height, 0.008, 0.2)
            };
          });
        if (!live) return;
        setOriginalTextItems(selectableText);
      } catch (err) {
        if (live) setMessage('এই PDF পৃষ্ঠাটি দেখানো যায়নি। অন্য PDF দিয়ে চেষ্টা করুন।');
      }
    }
    render();
    return () => { live = false; };
  }, [pdfDoc, page, scale]);

  useEffect(() => {
    let live = true;
    const renderNextPage = async () => {
      if (!pdfDoc || !nextCanvasRef.current || page >= pageCount) return;
      try {
        const pdfPage = await pdfDoc.getPage(page + 1);
        const viewport = pdfPage.getViewport({ scale });
        const canvas = nextCanvasRef.current;
        const outputScale = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
        canvas.width = Math.ceil(viewport.width * outputScale);
        canvas.height = Math.ceil(viewport.height * outputScale);
        canvas.style.width = viewport.width + 'px';
        canvas.style.height = viewport.height + 'px';
        await pdfPage.render({ canvasContext: canvas.getContext('2d', { alpha: false }), viewport, transform: [outputScale, 0, 0, outputScale, 0, 0], intent: 'display' }).promise;
      } catch (err) {
        if (live) setMessage('পরের PDF পৃষ্ঠাটি দেখানো যায়নি।');
      }
    };
    renderNextPage();
    return () => { live = false; };
  }, [pdfDoc, page, pageCount, scale]);

  const remember = (next) => {
    setHistory(old => [...old.slice(-29), items]);
    setRedoHistory([]);
    setItems(next);
  };

  const loadFile = async (f) => {
    if (!f) return;
    const isPdf = f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf');
    const isImage = f.type.startsWith('image/') || /\\.(png|jpe?g|webp|bmp)$/i.test(f.name);
    if (!isPdf && !isImage) {
      setMessage('PDF, JPG, PNG বা WebP ফাইল নির্বাচন করুন।');
      return;
    }
    setBusy(true); setMessage('');
    try {
      let bytes;
      if (isPdf) {
        bytes = await f.arrayBuffer();
      } else {
        // Turn the uploaded image into a one-page PDF background so every existing editor tool works on it.
        const imageUrl = URL.createObjectURL(f);
        try {
          const img = new Image();
          await new Promise((resolve, reject) => { img.onload = resolve; img.onerror = () => reject(new Error('ছবিটি খোলা যায়নি।')); img.src = imageUrl; });
          const canvas = document.createElement('canvas');
          canvas.width = img.naturalWidth; canvas.height = img.naturalHeight;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0);
          const out = await PDFDocument.create();
          const png = await out.embedPng(await new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('ছবি রূপান্তর করা যায়নি।')), 'image/png')).then(blob => blob.arrayBuffer()));
          const page = out.addPage([img.naturalWidth, img.naturalHeight]);
          page.drawImage(png, { x: 0, y: 0, width: img.naturalWidth, height: img.naturalHeight });
          bytes = await out.save();
        } finally { URL.revokeObjectURL(imageUrl); }
      }
      // Keep one copy for export; PDF.js may transfer its own buffer.
      const exportBytes = bytes.slice(0);
      const previewBytes = bytes.slice(0);
      const loaded = await pdfjsLib.getDocument({ data: new Uint8Array(previewBytes) }).promise;
      setFile(f); setPdfBytes(exportBytes); setPdfDoc(loaded); setPageCount(loaded.numPages);
      setPage(1); setItems([]); setHistory([]); setRedoHistory([]); setSelected(null); setPanOffset({ x: 0, y: 0 });
      setOriginalTextItems([]); setOriginalSelected(null); setOriginalTextValue('');
      setDownloadUrl(''); setEditedPdfBytes(null);
      setMessage(isImage ? 'ছবি খোলা হয়েছে। এখন Cover, Text, OCR, Copy Area, Signature, Undo/Redo-সহ PDF Editor-এর সব টুল ব্যবহার করতে পারবেন। Save করলে সম্পাদিত PDF ডাউনলোড হবে।' : 'PDF খোলা হয়েছে। সম্পাদনা শুরু করতে টুল নির্বাচন করুন।');
    } catch (err) {
      setMessage((isImage ? 'ছবি' : 'PDF') + ' খোলা যায়নি: ' + (err?.message || 'ফাইলটি সঠিক নয়।'));
    } finally { setBusy(false); }
  };

  const pointFromEvent = (e) => {
    const rect = wrapRef.current.getBoundingClientRect();
    return {
      x: clamp((e.clientX - rect.left) / rect.width, 0, 1),
      y: clamp((e.clientY - rect.top) / rect.height, 0, 1)
    };
  };

  const recognizeImageText = async () => {
    if (!canvasRef.current || !pdfDoc) return;
    setOcrBusy(true);
    setMessage('ছবির ভেতরের লেখা খোঁজা হচ্ছে। একটু অপেক্ষা করুন…');
    try {
      // OCR reads the rendered PDF page, so it can detect text that is part of a scanned image.
      const result = await recognize(canvasRef.current, 'ben+eng', {
        logger: info => {
          if (info.status === 'loading language traineddata' || info.status === 'recognizing text') {
            setMessage(info.status === 'recognizing text' ? 'বাংলা ও ইংরেজি লেখা পড়া হচ্ছে…' : 'বাংলা OCR ভাষা প্রস্তুত হচ্ছে…');
          }
        }
      });
      setOcrText(String(result.data?.text || '').trim());
      const words = (result.data?.words || [])
        .filter(word => word.text && word.text.trim() && word.confidence >= 25)
        .map((word, index) => {
          const box = word.bbox;
          return {
            id: 'ocr-' + page + '-' + index,
            text: word.text.trim(),
            x: clamp(box.x0 / canvasRef.current.width, 0, 1),
            y: clamp(box.y0 / canvasRef.current.height, 0, 1),
            w: clamp((box.x1 - box.x0) / canvasRef.current.width, 0.006, 1),
            h: clamp((box.y1 - box.y0) / canvasRef.current.height, 0.008, 0.2)
          };
        });
      setOriginalTextItems(old => [...old.filter(item => !item.id.startsWith('ocr-' + page + '-')), ...words]);
      setMessage(words.length
        ? words.length + 'টি ছবির লেখা পাওয়া গেছে। এখন PDF-এর লেখার ওপর ট্যাপ করে Bold/Color পরিবর্তন করুন।'
        : 'ছবির লেখা পাওয়া যায়নি। পরিষ্কার ও সোজা স্ক্যান দিয়ে চেষ্টা করুন।');
    } catch (err) {
      setMessage('OCR করা যায়নি। ইন্টারনেট সংযোগ দিয়ে আবার চেষ্টা করুন।');
    } finally {
      setOcrBusy(false);
    }
  };

  const moveOriginalSelection = (dx, dy) => {
    setOriginalSelected(old => old ? {
      ...old,
      x: clamp(old.x + dx, 0, 1 - old.w),
      y: clamp(old.y + dy, 0, 1 - old.h)
    } : old);
  };
  const resizeOriginalSelection = (dw, dh = dw) => {
    setOriginalSelected(old => old ? {
      ...old,
      w: clamp(old.w + dw, 0.008, 1 - old.x),
      h: clamp(old.h + dh, 0.012, 1 - old.y)
    } : old);
  };
  const [sampleColorMode, setSampleColorMode] = useState(false);
  const onPointerDown = (e) => {
    if (!pdfDoc || !wrapRef.current) return;
    activePointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (activePointers.current.size >= 2) {
      const pts = [...activePointers.current.values()].slice(0, 2);
      const distance = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      pinchState.current = { startDistance: Math.max(1, distance), startScale: scale };
      setDrag(null);
      e.preventDefault();
      try { (scrollRef.current || wrapRef.current).setPointerCapture(e.pointerId); } catch {}
      return;
    }
    // Existing-PDF text has its own click handler and selection panel.
    // Do not let the parent canvas pointer handler also treat it as an added overlay.
    if (tool === 'select' && e.target.closest('.pdf-original-text-hit')) return;
    const p = pointFromEvent(e);
    if (sampleColorMode && (selected || originalSelected)) {
      e.preventDefault();
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (ctx) {
        try {
          const cx = Math.min(canvas.width - 1, Math.max(0, Math.floor(p.x * canvas.width)));
          const cy = Math.min(canvas.height - 1, Math.max(0, Math.floor(p.y * canvas.height)));
          const radius = 3;
          const left = Math.max(0, cx - radius), top = Math.max(0, cy - radius);
          const right = Math.min(canvas.width, cx + radius + 1), bottom = Math.min(canvas.height, cy + radius + 1);
          const pixels = ctx.getImageData(left, top, right - left, bottom - top).data;
          let red = 0, green = 0, blue = 0, count = 0;
          for (let i = 0; i < pixels.length; i += 4) { red += pixels[i]; green += pixels[i + 1]; blue += pixels[i + 2]; count++; }
          const pixel = [Math.round(red / count), Math.round(green / count), Math.round(blue / count)];
          const hex = '#' + pixel.map(v => v.toString(16).padStart(2, '0')).join('');
          if (originalSelected) {
            setOriginalCoverColor(hex);
            setOriginalCoverTone(100);
            setMessage('PDF-এর আশেপাশের ৭×৭ পিক্সেলের গড় রং নেওয়া হয়েছে। রং হালকা/গাঢ় করে মিলিয়ে নিন।');
          } else {
            setItems(old => old.map(it => it.id === selected && it.type === 'cover' ? { ...it, color: hex, opacity: 1 } : it));
            setMessage('PDF-এর আশেপাশের ৭×৭ পিক্সেলের গড় রং নেওয়া হয়েছে। রং হালকা/গাঢ় করুন।');
          }
        } catch (err) { setMessage('এই জায়গার রং নেওয়া যায়নি। আবার চেষ্টা করুন।'); }
      }
      setSampleColorMode(false);
      return;
    }
    if (tool === 'select' && !e.target.closest('.pdf-overlay, .pdf-original-text-hit')) {
      e.preventDefault();
      try { (scrollRef.current || wrapRef.current).setPointerCapture(e.pointerId); } catch {}
      setDrag({ kind: 'pan', startClientX: e.clientX, startClientY: e.clientY, startOffsetX: panOffset.x, startOffsetY: panOffset.y });
      return;
    }
    if (tool === 'pan') {
      e.preventDefault();
      (scrollRef.current || wrapRef.current).setPointerCapture(e.pointerId);
      setDrag({ kind: 'pan', startClientX: e.clientX, startClientY: e.clientY, startOffsetX: panOffset.x, startOffsetY: panOffset.y });
      return;
    }
    if (tool === 'cover' || tool === 'oval-cover' || tool === 'copy-area') {
      e.preventDefault();
      wrapRef.current.setPointerCapture(e.pointerId);
      setDrag({ start: p, current: p, kind: tool === 'cover' ? 'cover' : tool === 'oval-cover' ? 'oval-cover' : 'copy-area' });
      return;
    }
    if (tool === 'text') {
      if (!textValue.trim()) { setMessage('আগে Text box-এ লেখা লিখুন।'); return; }
      const size = Number(fontSize) || 18;
      const measure = document.createElement('canvas').getContext('2d');
      measure.font = `${textItalic ? 'italic ' : ''}${textBold ? 'bold ' : ''}${size * scale * .72}px ${textFont || 'Arial'}`;
      const lines = String(textValue).split('\\n');
      const pageW = canvasRef.current?.clientWidth || 600;
      const pageH = canvasRef.current?.clientHeight || 800;
      const measuredW = Math.max(...lines.map(line => measure.measureText(line).width), 1) + 12;
      const textW = clamp(measuredW / pageW, 0.035, 0.92);
      const curved = textShape === 'curved';
      const curveBox = clamp(Math.max(textW, size * String(textValue).length * 2.4 / pageW), 0.14, 0.72);
      const item = { id: uid(), page, type: 'text', shape: curved ? 'curved' : 'straight', x: clamp(p.x - (curved ? curveBox : textW) / 2, 0, 1 - (curved ? curveBox : textW)), y: curved ? clamp(p.y - curveBox / 2, 0, 1 - curveBox) : p.y, w: curved ? curveBox : textW, h: curved ? curveBox : clamp((lines.length * size * scale * .9 + 8) / pageH, 0.025, 0.35), text: textValue, fontSize: size, color: textColor || '#111111', bold: textBold, italic: textItalic, underline: textUnderline, fontFamily: textFont };
      remember([...items, item]); setSelected(item.id); setTool('select'); return;
    }
    if (tool === 'image') {
      imageRef.current?.click();
      setPendingImagePoint(p);
      return;
    }
    const hit = [...pageItems].reverse().find(it => p.x >= it.x && p.x <= it.x + it.w && p.y >= it.y && p.y <= it.y + it.h);
    setSelected(hit?.id || null);
    if (hit) {
      // Selecting an added text/image/cover must close the old-PDF text editor.
      setOriginalSelected(null);
      e.preventDefault();
      wrapRef.current.setPointerCapture(e.pointerId);
      const handleZone = hit.type === 'image' ? 0.075 : 0.035;
      const nearCorner = p.x >= hit.x + hit.w - handleZone && p.y >= hit.y + hit.h - handleZone;
      setDrag({ kind: nearCorner ? 'resize' : 'move', id: hit.id, offsetX: p.x - hit.x, offsetY: p.y - hit.y, startX: hit.x, startY: hit.y, startW: hit.w, startH: hit.h, beforeItems: items });
    } else {
      e.preventDefault();
      wrapRef.current.setPointerCapture(e.pointerId);
      setDrag({ kind: 'pan', startClientX: e.clientX, startClientY: e.clientY, startOffsetX: panOffset.x, startOffsetY: panOffset.y });
    }
  };

  const [pendingImagePoint, setPendingImagePoint] = useState(null);
  const onPointerMove = (e) => {
    if (activePointers.current.has(e.pointerId)) {
      activePointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }
    if (pinchState.current && activePointers.current.size >= 2) {
      const pts = [...activePointers.current.values()].slice(0, 2);
      const distance = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      setScale(clamp(pinchState.current.startScale * distance / pinchState.current.startDistance, 0.55, 1.8));
      e.preventDefault();
      return;
    }
    if (!drag || !wrapRef.current) return;
    const p = pointFromEvent(e);
    if (drag.kind === 'cover' || drag.kind === 'oval-cover' || drag.kind === 'copy-area') setDrag(old => ({ ...old, current: p }));
    if (drag.kind === 'pan') {
      setPanOffset({
        x: drag.startOffsetX + (e.clientX - drag.startClientX),
        y: drag.startOffsetY + (e.clientY - drag.startClientY)
      });
    }
    if (drag.kind === 'move') {
      const next = items.map(it => it.id === drag.id ? { ...it, x: clamp(p.x - drag.offsetX, 0, 1 - it.w), y: clamp(p.y - drag.offsetY, 0, 1 - it.h) } : it);
      setItems(next);
    }
    if (drag.kind === 'resize') {
      const next = items.map(it => it.id === drag.id ? { ...it, w: clamp(p.x - drag.startX, 0.025, 1 - drag.startX), h: clamp(p.y - drag.startY, 0.018, 1 - drag.startY) } : it);
      setItems(next);
    }
  };
  const onPointerUp = (e) => {
    if (e?.pointerId != null) activePointers.current.delete(e.pointerId);
    if (pinchState.current) {
      if (activePointers.current.size < 2) {
        pinchState.current = null;
        setDrag(null);
      }
      return;
    }
    if (!drag) return;
    if (drag.kind === 'cover' || drag.kind === 'oval-cover') {
      const x = Math.min(drag.start.x, drag.current.x), y = Math.min(drag.start.y, drag.current.y);
      const w = Math.abs(drag.current.x - drag.start.x), h = Math.abs(drag.current.y - drag.start.y);
      if (w > 0.004 && h > 0.004) {
        const item = { id: uid(), page, type: drag.kind === 'oval-cover' ? 'oval-cover' : 'cover', x, y, w, h, color: '#ffffff', tone: 100 };
        remember([...items, item]); setSelected(item.id); setTool('select');
      }
    } else if (drag.kind === 'copy-area') {
      const x = Math.min(drag.start.x, drag.current.x), y = Math.min(drag.start.y, drag.current.y);
      const w = Math.abs(drag.current.x - drag.start.x), h = Math.abs(drag.current.y - drag.start.y);
      const canvas = canvasRef.current;
      if (canvas && w > 0.004 && h > 0.004) {
        const crop = document.createElement('canvas');
        crop.width = Math.max(1, Math.round(w * canvas.width));
        crop.height = Math.max(1, Math.round(h * canvas.height));
        const ctx = crop.getContext('2d');
        ctx.drawImage(canvas, Math.round(x * canvas.width), Math.round(y * canvas.height), crop.width, crop.height, 0, 0, crop.width, crop.height);
        setClipboard({ id: uid(), page, type: 'image', x, y, w, h, dataUrl: crop.toDataURL('image/png'), mime: 'image/png' });
        setMessage('PDF-এর নির্বাচিত লেখা/ছবি/অংশ কপি হয়েছে। Paste চাপুন, তারপর অন্য জায়গায় সরান।');
      } else setMessage('কপি করার জন্য PDF-এর ওপর আঙুল দিয়ে টেনে একটি অংশ নির্বাচন করুন।');
    } else if (drag.kind === 'move' || drag.kind === 'resize') {
      // Store the state from before this gesture, not the stale pointer-handler closure.
      setHistory(old => [...old.slice(-29), drag.beforeItems || items]);
    }
    setDrag(null);
  };

  const applyOriginalTextEdit = (coverOnly = false) => {
    if (!originalSelected) return;
    const cover = {
      id: uid(), page, type: 'cover',
      x: originalSelected.x, y: originalSelected.y,
      w: originalSelected.w, h: originalSelected.h,
      color: originalCoverColor || '#ffffff', tone: originalCoverTone
    };
    const nextItems = [...items, cover];
    if (!coverOnly) {
      const replacement = {
        id: uid(), page, type: 'text',
        x: originalSelected.x, y: originalSelected.y,
        w: originalSelected.w, h: originalSelected.h,
        text: originalTextValue || originalSelected.text,
        fontSize: Number(originalFontSize) || Math.max(8, Math.round(originalSelected.h * pageSize.current.height * 0.8)),
        color: originalTextColor || '#111111',
        bold: originalTextBold, italic: false, underline: false, fontFamily: 'Arial'
      };
      nextItems.push(replacement);
      setSelected(replacement.id);
      setMessage('নির্বাচিত PDF লেখা Background কভার করে নতুন রঙের editable লেখা বসানো হয়েছে। প্রয়োজনে নতুন লেখাটি Resize করুন।');
    } else {
      setSelected(cover.id);
      setMessage('নির্বাচিত PDF লেখাটি কভার করা হয়েছে।');
    }
    remember(nextItems);
    setOriginalSelected(null);
    setOriginalTextValue('');
  };

  const startSignature = (e) => {
    const canvas = signatureCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const ctx = canvas.getContext('2d');
    const x = (e.clientX - rect.left) * canvas.width / rect.width;
    const y = (e.clientY - rect.top) * canvas.height / rect.height;
    signatureDrawing.current = true;
    try { canvas.setPointerCapture(e.pointerId); } catch {}
    ctx.beginPath(); ctx.moveTo(x, y); e.preventDefault();
  };
  const drawSignature = (e) => {
    if (!signatureDrawing.current || !signatureCanvasRef.current) return;
    const canvas = signatureCanvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const ctx = canvas.getContext('2d');
    ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#111111';
    ctx.lineTo((e.clientX - rect.left) * canvas.width / rect.width, (e.clientY - rect.top) * canvas.height / rect.height);
    ctx.stroke(); e.preventDefault();
  };
  const stopSignature = () => { signatureDrawing.current = false; };
  const clearSignature = () => {
    const canvas = signatureCanvasRef.current;
    if (canvas) canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
  };
  const addSignatureToPdf = () => {
    const canvas = signatureCanvasRef.current;
    if (!canvas) return;
    const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    if (!pixels.some((v, i) => i % 4 === 3 && v > 0)) { setMessage('আগে বক্সের ভেতরে আঙুল দিয়ে স্বাক্ষর আঁকুন।'); return; }
    const dataUrl = canvas.toDataURL('image/png');
    const pageW = pageSize.current.width || 612;
    const pageH = pageSize.current.height || 792;
    const w = 0.28;
    const h = Math.min(0.12, w * (canvas.height / canvas.width) * (pageW / pageH));
    const item = { id: uid(), page, type: 'image', x: 0.36, y: 0.78, w, h, dataUrl, mime: 'image/png' };
    remember([...items, item]); setSelected(item.id); setTool('select'); setShowSignaturePad(false);
    setMessage('স্বাক্ষর PDF-এ যোগ হয়েছে। পৃষ্ঠায় ট্যাপ করে জায়গা ঠিক করুন, তারপর Save & Download চাপুন।');
  };

  const addImage = async (f) => {
    if (!f || !pendingImagePoint) return;
    if (!f.type.startsWith('image/')) { setMessage('একটি image ফাইল নির্বাচন করুন।'); return; }
    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = reject; reader.readAsDataURL(f);
    });
    const img = new Image();
    img.onload = () => {
      // Keep the image box tight to the image's real aspect ratio (including PDF page proportions).
      const pageW = pageSize.current.width || 612;
      const pageH = pageSize.current.height || 792;
      let w = 0.24;
      let h = w * (img.height / img.width) * (pageW / pageH);
      // Fit unusually tall images inside the page without adding empty space inside the box.
      if (h > 0.8) { w *= 0.8 / h; h = 0.8; }
      const item = { id: uid(), page, type: 'image', x: clamp(pendingImagePoint.x, 0, 1-w), y: clamp(pendingImagePoint.y, 0, 1-h), w, h, dataUrl, mime: f.type };
      remember([...items, item]); setSelected(item.id); setTool('select'); setPendingImagePoint(null); setMessage('ছবি যোগ হয়েছে। বর্ডার ছবির সঠিক সাইজে থাকবে।');
    };
    img.onerror = () => setMessage('ছবিটি খোলা যায়নি।');
    img.src = dataUrl;
  };

  const applyImageCrop = async () => {
    const found = items.find(it => it.id === selected && it.type === 'image');
    if (!found) return;
    const { left, top, right, bottom } = cropMargins;
    if (left + right >= 90 || top + bottom >= 90) {
      setMessage('Crop-এর দুই পাশের যোগফল ৯০%-এর কম রাখুন।');
      return;
    }
    try {
      const img = new Image();
      img.src = found.dataUrl;
      await new Promise((resolve, reject) => { img.onload = resolve; img.onerror = reject; });
      const sx = Math.round(img.naturalWidth * left / 100);
      const sy = Math.round(img.naturalHeight * top / 100);
      const sw = Math.max(1, Math.round(img.naturalWidth * (100 - left - right) / 100));
      const sh = Math.max(1, Math.round(img.naturalHeight * (100 - top - bottom) / 100));
      const canvas = document.createElement('canvas');
      canvas.width = sw; canvas.height = sh;
      canvas.getContext('2d').drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
      const dataUrl = canvas.toDataURL('image/png');
      const pageW = pageSize.current.width || 612;
      const pageH = pageSize.current.height || 792;
      const h = found.w * (sh / sw) * (pageW / pageH);
      const next = items.map(it => it.id === found.id ? { ...it, dataUrl, mime: 'image/png', h: clamp(h, 0.01, 1 - it.y) } : it);
      remember(next);
      setCropMargins({ left: 0, top: 0, right: 0, bottom: 0 });
      setMessage('ছবির Crop Apply হয়েছে। এখন সরাতে বা সাইজ বদলাতে পারবেন।');
    } catch {
      setMessage('ছবিটি Crop করা যায়নি।');
    }
  };

  const deleteSelected = () => {
    if (!selected) return;
    remember(items.filter(it => it.id !== selected)); setSelected(null);
  };
  const copySelected = () => {
    const found = items.find(it => it.id === selected);
    if (found) {
      setClipboard({ ...found });
      setMessage('নির্বাচিত লেখা/ছবি কপি হয়েছে। Paste চাপুন।');
    } else if (originalSelected) {
      setClipboard({
        id: uid(), page, type: 'text', x: originalSelected.x, y: originalSelected.y,
        w: originalSelected.w, h: originalSelected.h, text: originalSelected.text,
        fontSize: Math.max(1, Math.round(originalSelected.h * pageSize.current.height * 0.8)),
        color: '#111111', bold: false, italic: false, underline: false, fontFamily: 'Arial'
      });
      setMessage('PDF-এর নির্বাচিত লেখা কপি হয়েছে। Paste চাপুন।');
    }
  };
  const pasteItem = () => {
    if (!clipboard) return;
    const item = { ...clipboard, id: uid(), page, x: clamp(clipboard.x + 0.025, 0, 1 - clipboard.w), y: clamp(clipboard.y + 0.025, 0, 1 - clipboard.h) };
    remember([...items, item]); setSelected(item.id);
  };
  const undo = () => {
    if (!history.length) return;
    setRedoHistory(old => [...old.slice(-29), items]);
    setItems(history[history.length - 1]);
    setHistory(old => old.slice(0, -1));
    setSelected(null);
    setOriginalSelected(null);
  };
  const redo = () => {
    if (!redoHistory.length) return;
    setHistory(old => [...old.slice(-29), items]);
    setItems(redoHistory[redoHistory.length - 1]);
    setRedoHistory(old => old.slice(0, -1));
    setSelected(null);
    setOriginalSelected(null);
  };

  const exportPdf = async () => {
    if (!pdfBytes) return;
    setBusy(true); setMessage('সম্পাদিত PDF তৈরি হচ্ছে…');
    try {
      const out = await PDFDocument.load(pdfBytes.slice(0));
      const pages = out.getPages();
      for (const it of items) {
        const target = pages[it.page - 1];
        if (!target) continue;
        const { width, height } = target.getSize();
        const x = it.x * width, yTop = it.y * height, w = it.w * width, h = it.h * height;
        if (it.type === 'cover' || it.type === 'oval-cover') {
          const adjusted = adjustCoverColor(it.color || '#ffffff', it.tone ?? 100);
          const feather = Math.max(0, Math.min(24, Number(it.feather) || 0));
          if (feather > 0) {
            const pxPerPoint = 2;
            const pad = Math.ceil(feather * pxPerPoint * 2);
            const cw = Math.max(2, Math.ceil(w * pxPerPoint));
            const ch = Math.max(2, Math.ceil(h * pxPerPoint));
            const edge = Math.max(1, Math.ceil(feather * pxPerPoint));
            const coverCanvas = document.createElement('canvas');
            coverCanvas.width = cw + edge * 2;
            coverCanvas.height = ch + edge * 2;
            const coverCtx = coverCanvas.getContext('2d');
            coverCtx.fillStyle = adjusted;
            if (it.type === 'oval-cover') coverCtx.beginPath(), coverCtx.ellipse(coverCanvas.width/2, coverCanvas.height/2, cw/2, ch/2, 0, 0, Math.PI*2), coverCtx.fill();
            else coverCtx.fillRect(edge, edge, cw, ch);
            const blurred = document.createElement('canvas');
            blurred.width = coverCanvas.width + pad * 2;
            blurred.height = coverCanvas.height + pad * 2;
            const blurCtx = blurred.getContext('2d');
            blurCtx.filter = `blur(${edge}px)`;
            blurCtx.drawImage(coverCanvas, pad, pad);
            const png = await out.embedPng(await (await fetch(blurred.toDataURL('image/png'))).arrayBuffer());
            const extraX = feather * w / Math.max(1, w);
            const extraY = feather * h / Math.max(1, h);
            target.drawImage(png, { x: x - feather, y: height - yTop - h - feather, width: w + feather * 2, height: h + feather * 2 });
          } else {
            const hex = adjusted.replace('#', '');
            const color = { type: 'RGB', red: parseInt(hex.slice(0,2),16)/255, green: parseInt(hex.slice(2,4),16)/255, blue: parseInt(hex.slice(4,6),16)/255 };
            if (it.type === 'oval-cover') target.drawEllipse({ x: x + w / 2, y: height - yTop - h / 2, xScale: w / 2, yScale: h / 2, color });
            else target.drawRectangle({ x, y: height - yTop - h, width: w, height: h, color });
          }
        } else if (it.type === 'image') {
          const bytes = await (await fetch(it.dataUrl)).arrayBuffer();
          const embedded = it.mime === 'image/png' ? await out.embedPng(bytes) : await out.embedJpg(bytes);
          target.drawImage(embedded, { x, y: height - yTop - h, width: w, height: h });
        } else if (it.type === 'text') {
          const canvas = document.createElement('canvas');
          const pxFont = Math.max(2, it.fontSize * 2);
          const ctx = canvas.getContext('2d');
          ctx.font = `${it.italic ? 'italic ' : ''}${it.bold ? 'bold ' : ''}${pxFont}px ${it.fontFamily || 'Arial'}, sans-serif`;
          const lines = String(it.text).split('\n');
          const lineHeight = pxFont * 1.25;
          const measured = Math.max(1, ...lines.map(line => ctx.measureText(line).width + 12));
          canvas.width = Math.ceil(measured); canvas.height = Math.ceil(lineHeight * lines.length + 12);
          const draw = canvas.getContext('2d');
          draw.font = `${it.italic ? 'italic ' : ''}${it.bold ? 'bold ' : ''}${pxFont}px ${it.fontFamily || 'Arial'}, sans-serif`; draw.fillStyle = it.color || '#111111'; draw.textBaseline = 'top';
          lines.forEach((line, i) => { const y = 5 + i * lineHeight; draw.fillText(line, 5, y); if (it.underline) { const width = draw.measureText(line).width; draw.fillRect(5, y + pxFont * 0.92, width, Math.max(1, pxFont * 0.06)); } });
          if (it.shape === 'curved') {
            const sizePx = pxFont;
            const side = Math.max(160, Math.round(Math.min(w, h) * 3));
            canvas.width = side; canvas.height = side;
            const curvedCtx = canvas.getContext('2d');
            curvedCtx.clearRect(0,0,side,side);
            curvedCtx.font = `${it.italic ? 'italic ' : ''}${it.bold ? 'bold ' : ''}${sizePx}px ${it.fontFamily || 'Arial'}, sans-serif`;
            curvedCtx.fillStyle = it.color || '#111111'; curvedCtx.textAlign = 'center'; curvedCtx.textBaseline = 'middle';
            const chars = Array.from(String(it.text || ''));
            const widths = chars.map(ch=>curvedCtx.measureText(ch).width);
            const total = widths.reduce((a,b)=>a+b,0);
            const radius = side * 0.39;
            let angle = -Math.min(Math.PI * 0.9, total / Math.max(1,radius)) / 2;
            chars.forEach((ch,i)=>{ const step=widths[i]/Math.max(1,radius); angle += step/2; const a=angle; curvedCtx.save(); curvedCtx.translate(side/2+Math.sin(a)*radius, side/2-Math.cos(a)*radius); curvedCtx.rotate(a); curvedCtx.fillText(ch,0,0); if(it.underline) curvedCtx.fillRect(-widths[i]/2,sizePx*.55,widths[i],Math.max(1,sizePx*.06)); curvedCtx.restore(); angle += step/2; });
            const png = await out.embedPng(canvas.toDataURL('image/png'));
            target.drawImage(png,{x,y:height-yTop-h,width:w,height:h});
          } else {
            const png = await out.embedPng(canvas.toDataURL('image/png'));
            const drawW = canvas.width / 2, drawH = canvas.height / 2;
            target.drawImage(png, { x, y: height - yTop - drawH, width: drawW, height: drawH });
          }
        }
      }
      const bytes = await out.save();
      const blob = new Blob([bytes], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const name = (file?.name || 'document.pdf').replace(/\.pdf$/i, '') + '-edited.pdf';
      if (downloadUrl) URL.revokeObjectURL(downloadUrl);
      setDownloadUrl(url); setDownloadName(name); setEditedPdfBytes(bytes);
      setMessage('সম্পাদিত PDF-এর Preview তৈরি হয়েছে। ভালোভাবে দেখে তারপর Download চাপুন।');
    } catch (err) {
      setMessage('PDF তৈরি করা যায়নি: ' + (err?.message || 'অজানা সমস্যা'));
    } finally { setBusy(false); }
  };

  const downloadEditedImages = async (format) => {
    if (!editedPdfBytes) return;
    setBusy(true);
    setMessage(format.toUpperCase() + ' ছবি তৈরি হচ্ছে…');
    try {
      const doc = await pdfjsLib.getDocument({ data: new Uint8Array(editedPdfBytes.slice(0)) }).promise;
      const zip = new JSZip();
      for (let i = 1; i <= doc.numPages; i++) {
        const p = await doc.getPage(i);
        const viewport = p.getViewport({ scale: 2 });
        const canvas = document.createElement('canvas');
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        await p.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
        const blob = await new Promise(resolve => canvas.toBlob(resolve, format === 'jpg' ? 'image/jpeg' : 'image/png', format === 'jpg' ? 0.94 : undefined));
        if (!blob) throw new Error('ছবি তৈরি করা যায়নি।');
        zip.file('page-' + String(i).padStart(2, '0') + '.' + format, blob);
      }
      const archive = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(archive);
      const a = document.createElement('a');
      a.href = url;
      a.download = (downloadName.replace(/\.pdf$/i, '') || 'edited-document') + '-' + format.toUpperCase() + '.zip';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      setMessage(doc.numPages + ' পৃষ্ঠার ' + format.toUpperCase() + ' ছবি ZIP ফাইলে ডাউনলোড হয়েছে।');
    } catch (err) {
      setMessage('ছবি ডাউনলোড করা যায়নি: ' + (err?.message || 'অজানা সমস্যা'));
    } finally { setBusy(false); }
  };

  const selectedItem = items.find(it => it.id === selected);
  const nudgeSelected = (dx, dy) => {
    if (!selectedItem) return;
    setItems(old => old.map(it => it.id === selectedItem.id ? { ...it, x: clamp(it.x + dx, 0, 1 - it.w), y: clamp(it.y + dy, 0, 1 - it.h) } : it));
  };
  const updateSelectedText = (value) => {
    if (!selectedItem || selectedItem.type !== 'text') return;
    const size = Number(selectedItem.fontSize) || 18;
    const measureCanvas = document.createElement('canvas');
    const measure = measureCanvas.getContext('2d');
    measure.font = `${selectedItem.italic ? 'italic ' : ''}${selectedItem.bold ? 'bold ' : ''}${size * scale * .72}px ${selectedItem.fontFamily || 'Arial'}`;
    const lines = String(value).split('\\n');
    const pageW = canvasRef.current?.clientWidth || 600;
    const pageH = canvasRef.current?.clientHeight || 800;
    const measuredW = Math.max(1, ...lines.map(line => measure.measureText(line).width)) + 16;
    const w = clamp(measuredW / pageW, 0.004, 0.94);
    const h = clamp((lines.length * size * scale * .9 + 6) / pageH, 0.004, 0.8);
    setItems(old => old.map(it => it.id === selectedItem.id ? { ...it, text: value, w, h, x: clamp(it.x, 0, 1 - w) } : it));
  };

  const setSelectedFontSize = (rawSize) => {
    if (!selectedItem || selectedItem.type !== 'text') return;
    const nextSize = clamp(Number(rawSize) || 1, 1, 72);
    const pageW = canvasRef.current?.clientWidth || 600;
    const pageH = canvasRef.current?.clientHeight || 800;
    const measure = document.createElement('canvas').getContext('2d');
    measure.font = `${selectedItem.italic ? 'italic ' : ''}${selectedItem.bold ? 'bold ' : ''}${nextSize * scale * .72}px ${selectedItem.fontFamily || 'Arial'}`;
    const lines = String(selectedItem.text || '').split('\\n');
    const measuredW = Math.max(1, ...lines.map(line => measure.measureText(line).width)) + 16;
    const nextW = clamp(measuredW / pageW, 0.004, 0.94);
    const nextH = clamp((lines.length * nextSize * scale * .9 + 6) / pageH, 0.004, 0.8);
    setItems(old => old.map(it => it.id === selectedItem.id
      ? { ...it, fontSize: nextSize, w: nextW, h: nextH, x: clamp(it.x, 0, 1 - nextW) }
      : it));
  };
  const changeSelectedSize = (delta) => {
    if (!selectedItem || selectedItem.type !== 'text') return;
    setSelectedFontSize((Number(selectedItem.fontSize) || 18) + delta);
  };
  const changeSelectedBoxSize = (delta) => {
    if (!selectedItem || selectedItem.type !== 'text') return;
    setItems(old => old.map(it => it.id === selectedItem.id ? {
      ...it,
      w: clamp(it.w + delta, 0.004, 1 - it.x),
      h: clamp(it.h + delta * 0.65, 0.004, 1 - it.y)
    } : it));
  };
  const changeSelectedCoverSize = (delta) => {
    if (!selectedItem || selectedItem.type !== 'cover') return;
    setItems(old => old.map(it => it.id === selectedItem.id ? {
      ...it,
      w: clamp(it.w + delta, 0.015, 1 - it.x),
      h: clamp(it.h + delta * 0.65, 0.012, 1 - it.y)
    } : it));
  };
  const moveSelectedImage = (direction) => {
    const steps = { left: [-0.01, 0], right: [0.01, 0], up: [0, -0.01], down: [0, 0.01] };
    const [dx, dy] = steps[direction] || [0, 0];
    if (!selectedItem || selectedItem.type !== 'image') return;
    setItems(old => old.map(it => it.id === selectedItem.id ? {
      ...it,
      x: clamp(it.x + dx, 0, 1 - it.w),
      y: clamp(it.y + dy, 0, 1 - it.h)
    } : it));
  };
  const changeSelectedImageSize = (delta) => {
    if (!selectedItem || selectedItem.type !== 'image') return;
    setItems(old => old.map(it => {
      if (it.id !== selectedItem.id) return it;
      const ratio = it.h / Math.max(it.w, 0.001);
      const w = clamp(it.w + delta, 0.035, 1 - it.x);
      const h = clamp(w * ratio, 0.025, 1 - it.y);
      return { ...it, w, h };
    }));
  };

  return <div className="pdf-editor">
    <div className="pdf-editor-heading"><div><span className="pdf-editor-kicker">PDF WORKSPACE</span><h2>PDF Editor</h2><p>মূল PDF রেখে তার ওপর লেখা, ছবি ও whiteout যোগ করুন।</p></div>
      {pdfDoc && <button className="pdf-save" onClick={exportPdf} disabled={busy}><Download size={16}/>{busy ? 'Working…' : 'Save & Download'}</button>}
    </div>
    {!pdfDoc ? <label className="pdf-upload"><input type="file" accept="application/pdf,.pdf,image/png,image/jpeg,image/webp,image/bmp" onChange={e => loadFile(e.target.files?.[0])} hidden/><UploadCloud size={30}/><b>{busy ? 'ফাইল খোলা হচ্ছে…' : 'PDF অথবা ছবি নির্বাচন করুন'}</b><span>আপনার ফোন থেকে PDF, JPG, PNG বা WebP আপলোড করুন</span><small>ছবি খুললেও PDF Editor-এর সব টুল ব্যবহার করা যাবে; Save করলে PDF হবে</small></label> :
    <>
      <div className="pdf-toolbar">
        <button className={tool==='select'?'chosen':''} onClick={()=>setTool('select')}><MousePointer2 size={16}/> Select / Move</button>
        <button className={tool==='pan'?'chosen':''} onClick={()=>setTool('pan')}>✋ Move PDF</button>
        <button className={tool==='cover'?'chosen':''} onClick={()=>setTool('cover')}><Eraser size={16}/> Cover area</button>
        <button className={tool==='oval-cover'?'chosen':''} onClick={()=>setTool('oval-cover')}>◯ Oval Cover</button>
        <button className={tool==='copy-area'?'chosen':''} onClick={()=>{setTool('copy-area');setMessage('PDF-এর যেকোনো লেখা বা ছবির অংশের ওপর আঙুল দিয়ে টেনে নির্বাচন করুন।')}}><Copy size={16}/> Copy PDF Area</button>
        <button className={tool==='text'?'chosen':''} onClick={()=>{setTool('text');setOriginalSelected(null);setOriginalTextValue('');setMessage('নতুন লেখা যোগ করার মোড চালু। লেখা লিখে PDF-এর যেকোনো জায়গায় ট্যাপ করুন।');}}><Type size={16}/> Add text</button>
        <button className={tool==='image'?'chosen':''} onClick={()=>setTool('image')}><ImagePlus size={16}/> Add extra image</button>
        <button type="button" onClick={()=>setShowSignaturePad(v=>!v)}>✍️ Draw Signature</button>
        <button type="button" onClick={recognizeImageText} disabled={ocrBusy}>{ocrBusy ? 'ছবি পড়া হচ্ছে…' : 'ছবির লেখা খুঁজুন (OCR)'}</button>
        <button type="button" onClick={async()=>{if(!ocrText.trim())return;try{await navigator.clipboard.writeText(ocrText);setMessage('OCR থেকে পাওয়া বাংলা/ইংরেজি লেখা কপি হয়েছে।');}catch{const area=document.querySelector('[data-ocr-text]');if(area){area.focus();area.select();setMessage('লেখা সিলেক্ট হয়েছে—Copy চাপুন।');}}}} disabled={!ocrText.trim()}>OCR লেখা Copy</button>
        <button onClick={copySelected} disabled={!selected && !originalSelected}><Copy size={16}/> Copy</button>
        <button onClick={pasteItem} disabled={!clipboard}><ClipboardPaste size={16}/> Paste</button>
        <button onClick={undo} disabled={!history.length}><Undo2 size={16}/> Undo</button>
        <button onClick={redo} disabled={!redoHistory.length}>↪️ Redo</button>
        <button onClick={deleteSelected} disabled={!selected}><Trash2 size={16}/> Delete</button>
      </div>
      {ocrText && <div className="pdf-text-controls" style={{display:'flex',flexDirection:'column',gap:8,padding:12,margin:'10px 0',border:'1px solid #52617a',borderRadius:12}}>
        <b>OCR Result — বাংলা/ইংরেজি লেখা</b>
        <textarea data-ocr-text value={ocrText} onChange={e=>setOcrText(e.target.value)} rows={6} style={{width:'100%',boxSizing:'border-box',fontSize:16,lineHeight:1.6}} placeholder="OCR থেকে পাওয়া লেখা এখানে দেখাবে"/>
        <div style={{display:'flex',gap:8,flexWrap:'wrap'}}>
          <button type="button" onClick={async()=>{try{await navigator.clipboard.writeText(ocrText);setMessage('OCR লেখা কপি হয়েছে।');}catch{const area=document.querySelector('[data-ocr-text]');if(area){area.focus();area.select();setMessage('লেখা সিলেক্ট হয়েছে—Copy চাপুন।');}}}}>বাংলা লেখা Copy করুন</button>
          <button type="button" onClick={()=>setOcrText('')}>Clear</button>
        </div>
        <small>OCR-এ ভুল থাকলে এখানে সরাসরি ঠিক করে তারপর Copy করুন। পরিষ্কার ছবি ও সোজা লেখা হলে ফল ভালো হয়।</small>
      </div>}
      {showSignaturePad && <div className="pdf-text-controls" style={{display:'flex',flexDirection:'column',gap:10,padding:12,margin:'10px 0',border:'1px solid #52617a',borderRadius:12}}>
        <b>✍️ Draw Signature — আঙুল দিয়ে স্বাক্ষর করুন</b>
        <canvas ref={signatureCanvasRef} width={900} height={270} style={{width:'100%',height:150,background:'#ffffff',border:'1px solid #8b96a8',borderRadius:8,touchAction:'none'}} onPointerDown={startSignature} onPointerMove={drawSignature} onPointerUp={stopSignature} onPointerCancel={stopSignature}/>
        <div style={{display:'flex',gap:8,flexWrap:'wrap'}}>
          <button type="button" onClick={clearSignature}>Clear</button>
          <button type="button" onClick={addSignatureToPdf}>Add Signature to PDF</button>
          <button type="button" onClick={()=>setShowSignaturePad(false)}>Cancel</button>
        </div>
        <small>স্বাক্ষর যোগ হওয়ার পর পৃষ্ঠায় সেটি সরানো/ছোট-বড় করা যাবে।</small>
      </div>}
      {tool==='text' && <div className="pdf-text-controls"><input value={textValue} onChange={e=>setTextValue(e.target.value)} placeholder="এখানে নতুন লেখা লিখুন"/><label>Size <input type="number" min="1" max="72" value={fontSize} onChange={e=>setFontSize(e.target.value)}/></label><label>Text color <input aria-label="New text colour" type="color" value={textColor} onChange={e=>setTextColor(e.target.value)}/></label><label>Text shape <select value={textShape} onChange={e=>setTextShape(e.target.value)}><option value="straight">Straight</option><option value="curved">Round / Curved</option></select></label><label>Font <select value={textFont} onChange={e=>setTextFont(e.target.value)}><option>Arial</option><option>Georgia</option><option>Times New Roman</option><option>Courier New</option><option>Verdana</option></select></label><label>Bold <input type="checkbox" checked={textBold} onChange={e=>setTextBold(e.target.checked)}/></label><label>Italic <input type="checkbox" checked={textItalic} onChange={e=>setTextItalic(e.target.checked)}/></label><label>Underline <input type="checkbox" checked={textUnderline} onChange={e=>setTextUnderline(e.target.checked)}/></label><span>নতুন লেখা যোগ করার পর সেটি নির্বাচন করে নিচের Text box-এ আবার সম্পাদনা করুন। লেখা বাড়লে বক্সও স্বয়ংক্রিয়ভাবে বড় হবে।</span></div>}
      {selectedItem?.type === 'text' && <div className="pdf-text-controls"><textarea aria-label="Selected text" rows={3} value={selectedItem.text} onFocus={()=>setHistory(old=>[...old.slice(-29),items])} onChange={e=>updateSelectedText(e.target.value)} style={{width:'100%',minHeight:76,resize:'vertical',boxSizing:'border-box'}}/><label>Size <button type="button" onClick={()=>changeSelectedSize(-1)} aria-label="Decrease text size">−</button> <input type="number" min="1" max="72" value={selectedItem.fontSize || 18} onChange={e=>setSelectedFontSize(e.target.value)}/> <button type="button" onClick={()=>changeSelectedSize(1)} aria-label="Increase text size">＋</button></label><label>Box <button type="button" onClick={()=>changeSelectedBoxSize(-0.003)} aria-label="Make text box smaller">−</button> <button type="button" onClick={()=>changeSelectedBoxSize(0.003)} aria-label="Make text box bigger">＋</button></label><div className="pdf-nudge-controls" style={{display:'inline-flex',alignItems:'center',gap:4}}><button type="button" onClick={()=>nudgeSelected(-0.001,0)} aria-label="Move text left">⬅️</button><button type="button" onClick={()=>nudgeSelected(0.001,0)} aria-label="Move text right">➡️</button><button type="button" onClick={()=>nudgeSelected(0,-0.001)} aria-label="Move text up">⬆️</button><button type="button" onClick={()=>nudgeSelected(0,0.001)} aria-label="Move text down">⬇️</button></div><label>Color <input aria-label="Text colour" type="color" value={selectedItem.color || '#111111'} onChange={e=>setItems(old=>old.map(it=>it.id===selectedItem.id?{...it,color:e.target.value}:it))}/></label><label style={{display:'inline-flex',alignItems:'center',gap:5}}>Bold <input type="checkbox" checked={!!selectedItem.bold} onChange={e=>setItems(old=>old.map(it=>it.id===selectedItem.id?{...it,bold:e.target.checked}:it))}/></label><label>Italic <input type="checkbox" checked={!!selectedItem.italic} onChange={e=>setItems(old=>old.map(it=>it.id===selectedItem.id?{...it,italic:e.target.checked}:it))}/></label><label>Underline <input type="checkbox" checked={!!selectedItem.underline} onChange={e=>setItems(old=>old.map(it=>it.id===selectedItem.id?{...it,underline:e.target.checked}:it))}/></label><label>Font <select value={selectedItem.fontFamily || 'Arial'} onChange={e=>setItems(old=>old.map(it=>it.id===selectedItem.id?{...it,fontFamily:e.target.value}:it))}><option>Arial</option><option>Georgia</option><option>Times New Roman</option><option>Courier New</option><option>Verdana</option></select></label><label>X % <input type="number" min="0" max="100" value={Math.round(selectedItem.x*100)} onChange={e=>setItems(old=>old.map(it=>it.id===selectedItem.id?{...it,x:clamp((Number(e.target.value)||0)/100,0,1)}:it))}/></label><label>Y % <input type="number" min="0" max="100" value={Math.round(selectedItem.y*100)} onChange={e=>setItems(old=>old.map(it=>it.id===selectedItem.id?{...it,y:clamp((Number(e.target.value)||0)/100,0,1)}:it))}/></label><span>লেখার রং, Bold ও পৃষ্ঠায় অবস্থান এখান থেকে বদলান; Preview-তে সঙ্গে সঙ্গে দেখা যাবে।</span></div>}
      {originalSelected && <div className="pdf-text-controls" style={{display:'flex',flexDirection:'column',gap:10,padding:12,margin:'10px 0',border:'1px solid #52617a',borderRadius:12}}>
        <b>পুরোনো PDF লেখা পরিবর্তন</b>
        <div style={{fontSize:14,overflowWrap:'anywhere'}}>নির্বাচিত: {originalSelected.text}</div>
        <div style={{display:'flex',alignItems:'center',gap:8,flexWrap:'wrap'}}>
          <b>লেখার জায়গা সরান:</b>
          <button type="button" onClick={()=>moveOriginalSelection(-0.003,0)}>⬅️</button>
          <button type="button" onClick={()=>moveOriginalSelection(0.003,0)}>➡️</button>
          <button type="button" onClick={()=>moveOriginalSelection(0,-0.003)}>⬆️</button>
          <button type="button" onClick={()=>moveOriginalSelection(0,0.003)}>⬇️</button>
          <b>সাইজ:</b>
          <button type="button" onClick={()=>resizeOriginalSelection(-0.004,-0.003)}>− ছোট</button>
          <button type="button" onClick={()=>resizeOriginalSelection(0.004,0.003)}>＋ বড়</button>
        </div>
        <label style={{display:'flex',alignItems:'center',gap:10,flexWrap:'wrap'}}>লেখার গাঢ় রং <input aria-label="Existing PDF text colour" type="color" value={originalTextColor} onChange={e=>setOriginalTextColor(e.target.value)} style={{width:64,height:44}}/></label>
        <label style={{display:'flex',alignItems:'center',gap:8}}>লেখা মোটা (Bold) <input type="checkbox" checked={originalTextBold} onChange={e=>setOriginalTextBold(e.target.checked)}/></label>
        <label style={{display:'flex',alignItems:'center',gap:10,flexWrap:'wrap'}}>পেছনের Background রং <input aria-label="Background cover colour" type="color" value={originalCoverColor} onChange={e=>setOriginalCoverColor(e.target.value)} style={{width:64,height:44}}/></label>
        <label style={{display:'flex',alignItems:'center',gap:8}}>রং হালকা/গাঢ় <input type="range" min="50" max="150" value={originalCoverTone} onChange={e=>setOriginalCoverTone(Number(e.target.value))}/><span>{originalCoverTone}%</span></label>
        <button type="button" onClick={()=>{setTool('select');setSampleColorMode(true);setMessage('নির্বাচিত লেখার পাশের পরিষ্কার Background অংশে ট্যাপ করুন।')}}>PDF থেকে Background রং নিন</button>
        <label style={{display:'flex',alignItems:'center',gap:8,flexWrap:'wrap'}}>লেখা <input value={originalTextValue} onChange={e=>setOriginalTextValue(e.target.value)} style={{flex:'1 1 180px',minWidth:0}}/></label>
        <div style={{display:'flex',gap:8,flexWrap:'wrap'}}>
          <button type="button" onClick={()=>applyOriginalTextEdit(false)}>রং পরিবর্তন Apply</button>
          <button type="button" onClick={()=>setOriginalSelected(null)}>Cancel</button>
        </div>
        <small>নোট: Apply করলে নির্বাচিত পুরোনো লেখার জায়গায় আগে Background রঙের কভার বসবে, তারপর নতুন লেখা আলাদা editable text হিসেবে যোগ হবে। একরঙা পেছনে এটি ভালো কাজ করে; ছবি/প্যাটার্নযুক্ত পেছনের অংশ স্বয়ংক্রিয়ভাবে হুবহু ফিরিয়ে আনা যায় না।</small>
      </div>}
      <input ref={imageRef} type="file" accept="image/png,image/jpeg" hidden onChange={e=>addImage(e.target.files?.[0])}/>
      <div className="pdf-page-controls"><button onClick={()=>setPage(p=>Math.max(1,p-1))} disabled={page<=1}><ChevronLeft size={17}/></button><span>Page {page} / {pageCount}</span><button onClick={()=>setPage(p=>Math.min(pageCount,p+1))} disabled={page>=pageCount}><ChevronRight size={17}/></button><i/><button onClick={()=>setScale(s=>Math.max(.55,s-.1))}><ZoomOut size={16}/></button><span>{Math.round(scale*100)}%</span><button onClick={()=>setScale(s=>Math.min(1.8,s+.1))}><ZoomIn size={16}/></button><button type="button" onClick={()=>setShowAllPages(v=>!v)} style={{marginLeft:8,whiteSpace:"nowrap"}}>{showAllPages?"Close All Pages":"All Pages View"}</button></div>
      {showAllPages && <section className="pdf-all-pages-view" style={{display:"flex",flexDirection:"column",alignItems:"center",gap:14,padding:12,margin:"10px 0 16px",border:"1px solid #796df2",borderRadius:12,background:"#8881"}}>
        <b>All Pages · {pageCount} pages (উপরে-নিচে)</b>
        <div style={{display:"flex",flexDirection:"column",alignItems:"center",gap:16,width:"100%"}}>
          {Array.from({length:pageCount},(_,index)=><PdfPageThumbnail key={index+1} pdfDoc={pdfDoc} pageNumber={index+1} onSelect={number=>{setPage(number);setShowAllPages(false);setSelected(null);setOriginalSelected(null);setPanOffset({x:0,y:0});}}/>)}
        </div>
        <small>যে পৃষ্ঠা সম্পাদনা করতে চান সেটিতে ট্যাপ করুন। আগের সব PDF Editor টুল সেই পৃষ্ঠায় কাজ করবে।</small>
      </section>}
      <div className="pdf-canvas-scroll" ref={scrollRef} style={{touchAction:['pan','cover','select'].includes(tool) ? 'none' : 'pan-x pan-y'}} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}><div className="pdf-page-wrap" ref={wrapRef} style={{transform:`translate(${panOffset.x}px, ${panOffset.y}px)`}}>
        <canvas ref={canvasRef}/>
        {tool==='select' && originalTextItems.map(it => <button
          key={it.id}
          type="button"
          className={'pdf-original-text-hit '+(originalSelected?.id===it.id?'is-original-selected':'')}
          aria-label={'Select existing PDF text: ' + it.text}
          onClick={(e) => {
            e.stopPropagation();
            setOriginalSelected(it);
            setOriginalTextValue(it.text);
            setOriginalTextColor('#111111');
            setOriginalTextBold(true);
            setOriginalCoverColor('#ffffff');
            setOriginalFontSize(Math.max(8, Math.round(it.h * pageSize.current.height * 0.8)));
            setSelected(null);
            setMessage('লেখা সিলেক্ট হয়েছে। নিচে Color বেছে Apply চাপুন।');
          }}
          style={{position:'absolute',left:(it.x*100)+'%',top:(it.y*100)+'%',width:(it.w*100)+'%',height:(it.h*100)+'%',padding:0,margin:0,border:originalSelected?.id===it.id?'2px solid #796df2':'1px solid transparent',background:originalSelected?.id===it.id?'#8178ef35':'transparent',zIndex:3,touchAction:'manipulation',pointerEvents:'auto'}}
        />)}
        {pageItems.map(it => <div key={it.id} className={'pdf-overlay '+(it.type==='image'?'pdf-overlay-image ':'')+(selected===it.id && it.type!=='text'?'is-selected':'')} style={{left:(it.x*100)+'%',top:(it.y*100)+'%',width:(it.w*100)+'%',height:(it.h*100)+'%',background:(it.type==='cover'||it.type==='oval-cover')?adjustCoverColor(it.color || '#ffffff', it.tone ?? 100):'transparent',borderRadius:it.type==='oval-cover'?'50%':0,boxShadow:(it.type==='cover'||it.type==='oval-cover')&&it.feather?`0 0 ${it.feather}px ${Math.max(1,it.feather/2)}px ${adjustCoverColor(it.color || '#ffffff', it.tone ?? 100)}`:'none',border:'none',padding:it.type==='image'?0:2,color:'#111',fontSize:Math.max(1,(it.fontSize || 18)*scale*.72)+'px',fontWeight:it.bold?'700':'400',fontStyle:it.italic?'italic':'normal',textDecoration:it.underline?'underline':'none',fontFamily:it.fontFamily || 'Arial',color:it.color || '#111111',whiteSpace:'pre',lineHeight:1.25,position:'absolute',zIndex:4,pointerEvents:'auto',boxSizing:'border-box',overflow:'visible'}}>{it.type==='text'?(it.shape==='curved'?<svg viewBox="0 0 1000 1000" width="100%" height="100%" style={{overflow:'visible'}}><defs><path id={'curve-'+it.id} d="M 110,500 A 390,390 0 1,1 890,500"/></defs><text fill={it.color||'#111111'} fontSize={Math.max(18,(it.fontSize||18)*2.4)} fontWeight={it.bold?'700':'400'} fontStyle={it.italic?'italic':'normal'} textAnchor="middle" fontFamily={it.fontFamily||'Arial'}><textPath href={'#curve-'+it.id} startOffset="50%">{it.text}</textPath></text></svg>:it.text):it.type==='image'?<img src={it.dataUrl} alt="Added image"/>:null}</div>)}
        {(drag?.kind==='cover' || drag?.kind==='copy-area')&&<div className="pdf-cover-preview" style={{left:Math.min(drag.start.x,drag.current.x)*100+'%',top:Math.min(drag.start.y,drag.current.y)*100+'%',width:Math.abs(drag.current.x-drag.start.x)*100+'%',height:Math.abs(drag.current.y-drag.start.y)*100+'%',background:drag.kind==='copy-area'?'#796df244':'#ffffff88',border:'1px dashed #796df2'}}/>}
      </div>
      {page < pageCount && <div className="pdf-next-page-preview" style={{display:'flex',flexDirection:'column',alignItems:'center',gap:8,marginTop:16,padding:10,border:'1px solid #7775',borderRadius:10,background:'#8881'}}>
        <div style={{fontWeight:700,fontSize:13}}>পরের পৃষ্ঠা · Page {page + 1}</div>
        <button type="button" onClick={()=>{setPage(page + 1);setSelected(null);setOriginalSelected(null);setPanOffset({x:0,y:0});}} style={{display:'block',maxWidth:'100%',padding:0,border:'2px solid #796df2',borderRadius:4,background:'#fff',lineHeight:0,cursor:'pointer'}}>
          <canvas ref={nextCanvasRef} style={{display:'block',maxWidth:'100%',height:'auto'}}/>
        </button>
        <small>এই পৃষ্ঠায় কাজ করতে ছবিটিতে ট্যাপ করুন।</small>
      </div>}
      </div>
      <div className="pdf-editor-hint">{tool==='pan'?'Move PDF চালু আছে: PDF পৃষ্ঠার ওপর আঙুল রেখে টানুন, পৃষ্ঠা সরবে। সম্পাদনার জন্য Select / Move চাপুন।':tool==='cover'?'আঙুল চেপে ধরে টেনে কভার আঁকুন। তৈরি হলে নিচের ডান কোণার হ্যান্ডেল টেনে আকার বদলান, মাঝখান ধরে সরান।':tool==='text'?'লেখা লিখে পৃষ্ঠায় ট্যাপ করুন।':tool==='image'?'Add image চাপুন, তারপর ছবিটি নির্বাচন করুন।':'যোগ করা লেখা/ছবি/কভার ট্যাপ করে সরান বা কপি করুন।'}</div>
      {selectedItem && <div className="pdf-selected-info">Selected: {selectedItem.type} · Page {selectedItem.page} {selectedItem.type === 'image' && <>
        <div className="pdf-image-controls" style={{display:'flex',alignItems:'center',gap:8,flexWrap:'wrap',margin:'10px 0'}}>
          <b>Image:</b>
          <button type="button" onClick={()=>moveSelectedImage('left')} aria-label="Move image left">⬅️</button>
          <button type="button" onClick={()=>moveSelectedImage('right')} aria-label="Move image right">➡️</button>
          <button type="button" onClick={()=>moveSelectedImage('up')} aria-label="Move image up">⬆️</button>
          <button type="button" onClick={()=>moveSelectedImage('down')} aria-label="Move image down">⬇️</button>
          <span>Size</span>
          <button type="button" onClick={()=>changeSelectedImageSize(-0.015)} aria-label="Make image smaller">−</button>
          <button type="button" onClick={()=>changeSelectedImageSize(0.015)} aria-label="Make image bigger">＋</button>
          <span>কোণার গোল হ্যান্ডেল ধরেও আকার বদলান</span>
        </div>
        <div className="pdf-image-crop" style={{display:'grid',gridTemplateColumns:'repeat(2,minmax(0,1fr))',gap:8,margin:'8px 0',padding:10,border:'1px solid #8885',borderRadius:10}}>
          <b style={{gridColumn:'1 / -1'}}>Crop image (কেটে বাদ দিন)</b>
          {['left','top','right','bottom'].map(side=><label key={side} style={{display:'grid',gap:3,fontSize:12}}>{side==='left'?'বাম':side==='top'?'উপর':side==='right'?'ডান':'নিচ'} {cropMargins[side]}%
            <input type="range" min="0" max="45" value={cropMargins[side]} onChange={e=>setCropMargins(old=>({...old,[side]:Number(e.target.value)}))}/>
          </label>)}
          <button type="button" onClick={()=>setCropMargins({left:0,top:0,right:0,bottom:0})}>Reset crop</button>
          <button type="button" onClick={applyImageCrop} disabled={!Object.values(cropMargins).some(v=>v>0)}>Apply Crop</button>
        </div>
      </>}
      {selectedItem.type === 'cover' && <>
        <div className="pdf-cover-controls" style={{display:'flex',alignItems:'center',gap:8,flexWrap:'wrap',margin:'10px 0'}}>
          <b>Cover area:</b>
          <button type="button" onClick={()=>nudgeSelected(-0.001,0)} aria-label="Move cover left">⬅️</button>
          <button type="button" onClick={()=>nudgeSelected(0.001,0)} aria-label="Move cover right">➡️</button>
          <button type="button" onClick={()=>nudgeSelected(0,-0.001)} aria-label="Move cover up">⬆️</button>
          <button type="button" onClick={()=>nudgeSelected(0,0.001)} aria-label="Move cover down">⬇️</button>
          <span>Size</span>
          <button type="button" onClick={()=>changeSelectedCoverSize(-0.01)} aria-label="Make cover smaller">−</button>
          <button type="button" onClick={()=>changeSelectedCoverSize(0.01)} aria-label="Make cover bigger">＋</button>
          <label style={{display:'inline-flex',alignItems:'center',gap:8}}>Cover colour <input aria-label="Cover colour" type="color" value={selectedItem.color || '#ffffff'} onChange={e=>setItems(old=>old.map(it=>it.id===selectedItem.id?{...it,color:e.target.value}:it))}/></label>
          <label style={{display:'inline-flex',alignItems:'center',gap:6}}>হালকা/গাঢ় <input aria-label='Cover tone' type='range' min='10' max='100' value={selectedItem.tone ?? 100} onChange={e=>setItems(old=>old.map(it=>it.id===selectedItem.id?{...it,tone:Number(e.target.value)}:it))}/><span>{selectedItem.tone ?? 100}%</span></label>
          <label style={{display:'inline-flex',alignItems:'center',gap:6}}>চারপাশ মিশ্রণ <input aria-label="Soft cover edge" type="range" min="0" max="24" value={selectedItem.feather ?? 0} onChange={e=>setItems(old=>old.map(it=>it.id===selectedItem.id?{...it,feather:Number(e.target.value)}:it))}/><span>{selectedItem.feather ?? 0}px</span></label>
          <button onClick={()=>{setTool('select');setSampleColorMode(true);setMessage('PDF-এর যে পরিষ্কার জায়গার রং নিতে চান সেখানে ট্যাপ করুন। রং নেওয়ার পর রং হালকা/গাঢ় করে মিলিয়ে নিন।')}}>PDF থেকে রং নিন</button>
        </div>
      </>} <button onClick={deleteSelected}>Remove</button></div>}
    </>}
    {message && <div className="pdf-editor-message">{message}</div>}
    {downloadUrl && <section className="pdf-export-preview" style={{marginTop:16,padding:12,border:'1px solid #7775',borderRadius:12}}>
      <h3 style={{margin:'0 0 10px'}}>সম্পাদিত PDF Preview</h3>
      <iframe title="Edited PDF preview" src={downloadUrl} style={{width:'100%',height:'70vh',minHeight:420,border:'1px solid #888',borderRadius:8,background:'#fff'}}/>
      <div style={{display:'flex',gap:10,flexWrap:'wrap',marginTop:12}}>
        <a href={downloadUrl} target="_blank" rel="noreferrer" style={{padding:'10px 14px',border:'1px solid currentColor',borderRadius:8}}>নতুন ট্যাবে Preview</a>
        <a href={downloadUrl} download={downloadName} style={{padding:'10px 14px',background:'#6256d9',color:'#fff',borderRadius:8,fontWeight:700}}>Download edited PDF</a>
        <button type="button" disabled={busy} onClick={()=>downloadEditedImages('jpg')} style={{padding:'10px 14px',border:'1px solid currentColor',borderRadius:8}}>Download JPG</button>
        <button type="button" disabled={busy} onClick={()=>downloadEditedImages('png')} style={{padding:'10px 14px',border:'1px solid currentColor',borderRadius:8}}>Download PNG</button>
        <small style={{flexBasis:'100%'}}>JPG/PNG-তে প্রতিটি PDF পৃষ্ঠা আলাদা ছবি হবে; একাধিক পৃষ্ঠা হলে ZIP ফাইলে পাবেন।</small>
      </div>
    </section>}
    <div className="pdf-editor-note"><b>গুরুত্বপূর্ণ:</b> Cover area নির্বাচিত জায়গার ওপর রঙের অংশ বসায়; নিচের পুরোনো লেখা/ছবি PDF-এর ভেতরে থাকে। জটিল ব্যাকগ্রাউন্ড স্বয়ংক্রিয়ভাবে পুনর্গঠন করা হয় না। সম্পাদিত কপি ডাউনলোড হবে, আসল ফাইল বদলাবে না।</div>
  </div>;
}
