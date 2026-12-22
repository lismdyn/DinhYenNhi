
(() => {
  const STORE_KEY = "hhd_portfolio_content_v1";
  const DB_NAME = "hhd_portfolio_files";
  const DB_STORE = "pdfs";
  const $ = (s, root=document) => root.querySelector(s);
  const $$ = (s, root=document) => [...root.querySelectorAll(s)];
  let editing = false;
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(STORE_KEY) || "{}"); } catch {}
  const fields = $$("[data-edit-key]");
  fields.forEach(el => {
    const key = el.dataset.editKey;
    if (Object.prototype.hasOwnProperty.call(saved,key)) el.innerHTML = saved[key];
  });
  const toggle = $("#editToggle"), save = $("#saveContent"), reset = $("#resetContent");
  function setEditing(on) {
    editing = on;
    fields.forEach(el => { el.contentEditable = on ? "true" : "false"; el.classList.toggle("editable-active",on); });
    if(toggle) toggle.textContent = on ? "✓ Hoàn tất chỉnh sửa" : "✎ Chỉnh sửa";
    if(save) save.hidden = !on;
    const hint=$("#editHint");
    if(hint) hint.textContent = on ? "Bạn có thể bấm vào nội dung để sửa trực tiếp. Nhấn Lưu thay đổi để lưu." : "Bật chỉnh sửa để thay đổi chữ trực tiếp trên trang.";
  }
  toggle?.addEventListener("click",()=>setEditing(!editing));
  save?.addEventListener("click",()=>{
    const data={};
    fields.forEach(el=>data[el.dataset.editKey]=el.innerHTML);
    localStorage.setItem(STORE_KEY,JSON.stringify(data));
    setEditing(false);
    const hint=$("#editHint"); if(hint) hint.textContent="Đã lưu nội dung trên trình duyệt này.";
  });
  reset?.addEventListener("click",()=>{
    if(!confirm("Khôi phục nội dung mặc định của trang này? Nội dung đã lưu ở các trang khác không bị ảnh hưởng.")) return;
    fields.forEach(el=>{delete saved[el.dataset.editKey];});
    const all={}; try{Object.assign(all,JSON.parse(localStorage.getItem(STORE_KEY)||"{}"));}catch{}
    fields.forEach(el=>delete all[el.dataset.editKey]);
    localStorage.setItem(STORE_KEY,JSON.stringify(all));
    location.reload();
  });
  const page = location.pathname.endsWith("projects.html") ? "projects" : location.pathname.endsWith("conclusion.html") ? "conclusion" : "about";
  $$(".main-nav a").forEach(a=>{if(a.dataset.page===page)a.classList.add("active");});
  $("#year") && ($("#year").textContent=new Date().getFullYear());

  // Project selector
  const tabs=$$("[data-project-tab]"), panels=$$("[data-project-panel]");
  tabs.forEach(tab=>tab.addEventListener("click",()=>{
    const n=tab.dataset.projectTab;
    tabs.forEach(t=>t.classList.toggle("active",t===tab));
    panels.forEach(p=>p.hidden=p.dataset.projectPanel!==n);
  }));

  // IndexedDB keeps uploaded PDFs available on this browser after refresh.
  function openDB(){
    return new Promise((resolve,reject)=>{
      if(!("indexedDB" in window)){reject(new Error("Trình duyệt không hỗ trợ lưu tệp cục bộ."));return;}
      const req=indexedDB.open(DB_NAME,1);
      req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains(DB_STORE))req.result.createObjectStore(DB_STORE);};
      req.onsuccess=()=>resolve(req.result); req.onerror=()=>reject(req.error);
    });
  }
  async function putPdf(key,file){
    const db=await openDB();
    return new Promise((resolve,reject)=>{
      const tx=db.transaction(DB_STORE,"readwrite");tx.objectStore(DB_STORE).put({name:file.name,blob:file,type:file.type},key);
      tx.oncomplete=()=>{db.close();resolve();};tx.onerror=()=>{db.close();reject(tx.error);};
    });
  }
  async function getPdf(key){
    const db=await openDB();
    return new Promise((resolve,reject)=>{
      const tx=db.transaction(DB_STORE,"readonly"),req=tx.objectStore(DB_STORE).get(key);
      req.onsuccess=()=>{db.close();resolve(req.result||null);};req.onerror=()=>{db.close();reject(req.error);};
    });
  }
  async function deletePdf(key){
    const db=await openDB();
    return new Promise((resolve,reject)=>{
      const tx=db.transaction(DB_STORE,"readwrite");tx.objectStore(DB_STORE).delete(key);
      tx.oncomplete=()=>{db.close();resolve();};tx.onerror=()=>{db.close();reject(tx.error);};
    });
  }
  const activeUrls=[];
  function showPdf(n,record){
    const status=$("#fileStatus"+n), box=$("#pdfContainer"+n);
    box.innerHTML="";
    if(!record){status.textContent="Chưa có PDF được tải lên cho bài này.";return;}
    const url=URL.createObjectURL(record.blob);activeUrls.push(url);
    status.textContent="Đã lưu: "+record.name+" · "+(record.blob.size/1024/1024).toFixed(2)+" MB";
    const frame=document.createElement("iframe");frame.className="pdf-preview";frame.title="Xem trước "+record.name;frame.src=url;
    const download=document.createElement("a");download.className="action-button primary";download.href=url;download.download=record.name;download.textContent="Tải PDF xuống";
    const wrap=document.createElement("div");wrap.className="project-actions";wrap.append(download);
    box.append(wrap,frame);
  }
  for(let n=1;n<=6;n++){
    const input=$("#pdfUpload"+n);
    if(!input)continue;
    getPdf("project-"+n).then(r=>showPdf(n,r)).catch(()=>{});
    input.addEventListener("change",async()=>{
      const file=input.files?.[0];if(!file)return;
      if(file.type!=="application/pdf" && !file.name.toLowerCase().endsWith(".pdf")){alert("Vui lòng chọn tệp PDF.");input.value="";return;}
      try{await putPdf("project-"+n,file);showPdf(n,{name:file.name,blob:file});}
      catch(e){alert("Không thể lưu PDF: "+e.message);}
      input.value="";
    });
    $$(`[data-remove-pdf="${n}"]`).forEach(btn=>btn.addEventListener("click",async()=>{
      if(!confirm("Xóa PDF đang gắn với bài "+n+"?"))return;
      await deletePdf("project-"+n);showPdf(n,null);
    }));
  }

  // Profile photo upload and persistence (shared IndexedDB store).
  const profileInput=$("#profileImageUpload");
  const profilePreview=$("#profilePreview");
  const profileEmpty=$("#profileEmpty");
  const removeProfile=$("#removeProfileImage");
  let profileUrl=null;
  async function renderProfilePhoto(){
    if(!profilePreview || !profileEmpty)return;
    try{
      const record=await getPdf("profile-image");
      if(profileUrl){URL.revokeObjectURL(profileUrl);profileUrl=null;}
      if(record && record.blob){
        profileUrl=URL.createObjectURL(record.blob);
        profilePreview.src=profileUrl;
        profilePreview.hidden=false;
        profileEmpty.hidden=true;
      }else{
        profilePreview.hidden=true;
        profilePreview.removeAttribute("src");
        profileEmpty.hidden=false;
      }
    }catch(e){console.warn("Không thể tải ảnh cá nhân:",e);}
  }
  profileInput?.addEventListener("change",async()=>{
    const file=profileInput.files?.[0];if(!file)return;
    if(!file.type.startsWith("image/")){alert("Vui lòng chọn tệp ảnh hợp lệ.");profileInput.value="";return;}
    try{
      await putPdf("profile-image",file);
      await renderProfilePhoto();
    }catch(e){alert("Không thể lưu ảnh: "+e.message);}
    profileInput.value="";
  });
  removeProfile?.addEventListener("click",async()=>{
    if(!confirm("Bạn muốn xóa ảnh cá nhân hiện tại?"))return;
    await deletePdf("profile-image");
    await renderProfilePhoto();
  });
  if(profilePreview)renderProfilePhoto();


  // Export a clean, static website ZIP with the latest saved text and uploaded media.
  async function exportStaticWebsite(){
    const btn=$("#exportStatic");
    const original=btn?.textContent;
    if(btn){btn.disabled=true;btn.textContent="Đang đóng gói...";}
    try{
      if(!window.JSZip){
        await new Promise((resolve,reject)=>{
          const sc=document.createElement("script");
          sc.src="https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js";
          sc.onload=resolve;sc.onerror=()=>reject(new Error("Không tải được thư viện đóng gói ZIP. Hãy kiểm tra kết nối Internet."));
          document.head.appendChild(sc);
        });
      }
      const zip=new JSZip();
      const data={};
      try{Object.assign(data,JSON.parse(localStorage.getItem(STORE_KEY)||"{}"));}catch{}
      const pages=["index.html","projects.html","conclusion.html"];
      for(const name of pages){
        const parser=new DOMParser();
        const doc=parser.parseFromString(window.PORTFOLIO_TEMPLATES[name],"text/html");
        doc.querySelectorAll("[data-edit-key]").forEach(el=>{
          const key=el.dataset.editKey;
          if(Object.prototype.hasOwnProperty.call(data,key))el.innerHTML=data[key];
          el.removeAttribute("contenteditable");
          el.classList.remove("editable-active");
        });
        doc.querySelector(".edit-toolbar")?.remove();
        doc.querySelectorAll('script[src="assets/js/main.js"],script[src="assets/js/export-templates.js"]').forEach(x=>x.remove());
        // Add the minimal static behaviour: project tabs and current-year label.
        const staticScript=doc.createElement("script");
        staticScript.src="assets/js/static.js";
        doc.body.appendChild(staticScript);
        zip.file(name,"<!doctype html>\n"+doc.documentElement.outerHTML);
      }
      // Bundle the six converted Word viewers, original DOCX files, and extracted images.
      // The source site should be opened through a local/web server so fetch() can read these assets.
      const wordAssets = [
        ...Array.from({length:6},(_,i)=>`assets/docs/bai-${i+1}.html`),
        ...Array.from({length:6},(_,i)=>`assets/docs/bai-${i+1}.docx`)
      ];
      for (const path of wordAssets) {
        const response = await fetch(path);
        if (!response.ok) throw new Error("Không đọc được tài liệu: " + path);
        zip.file(path, await response.blob());
      }
      // Include extracted illustrations used by the converted Word pages.
      const imageNames = [
        ...Array.from({length:6},(_,i)=>i+1).flatMap(n=>{
          const html=window.PORTFOLIO_TEMPLATES[`assets/docs/bai-${n}.html`];
          return [];
        })
      ];
      const imagePaths = [...new Set([...document.querySelectorAll('.word-preview')].flatMap(()=>[]))];
      // Image files are fetched from the image references present in the six viewer documents.
      for (let n=1;n<=6;n++) {
        const response=await fetch(`assets/docs/bai-${n}.html`);
        const html=await response.text();
        const paths=[...html.matchAll(/src=[\"'](images\/[^\"']+)[\"']/g)].map(m=>`assets/docs/${m[1]}`);
        for (const path of paths) {
          if (zip.file(path)) continue;
          const img=await fetch(path);
          if(img.ok) zip.file(path,await img.blob());
        }
      }
      // Export the chosen profile image, if one exists.
      const profile=await getPdf("profile-image").catch(()=>null);
      if(profile?.blob){
        const ext=(profile.name?.split(".").pop()||"jpg").replace(/[^\w]/g,"")||"jpg";
        zip.file("assets/uploads/profile-image."+ext,profile.blob);
        const doc=new DOMParser().parseFromString(zip.files["index.html"] ? await zip.files["index.html"].async("string") : window.PORTFOLIO_TEMPLATES["index.html"],"text/html");
        const preview=doc.querySelector("#profilePreview");
        const empty=doc.querySelector("#profileEmpty");
        if(preview){preview.src="assets/uploads/profile-image."+ext;preview.hidden=false;}
        if(empty)empty.remove();
        doc.querySelector("#profileImageUpload")?.remove();
        doc.querySelector("#removeProfileImage")?.remove();
        doc.querySelector('label[for="profileImageUpload"]')?.remove();
        zip.file("index.html","<!doctype html>\n"+doc.documentElement.outerHTML);
      }else{
        const doc=new DOMParser().parseFromString(zip.files["index.html"] ? await zip.files["index.html"].async("string") : window.PORTFOLIO_TEMPLATES["index.html"],"text/html");
        doc.querySelector(".profile-upload-actions")?.remove();
        doc.querySelector(".profile-upload-note")?.remove();
        zip.file("index.html","<!doctype html>\n"+doc.documentElement.outerHTML);
      }
      zip.file("assets/css/style.css",window.PORTFOLIO_TEMPLATES["assets/css/style.css"]);
      zip.file("assets/js/static.js",`document.querySelectorAll("[data-project-tab]").forEach(t=>t.addEventListener("click",()=>{const n=t.dataset.projectTab;document.querySelectorAll("[data-project-tab]").forEach(x=>x.classList.toggle("active",x===t));document.querySelectorAll("[data-project-panel]").forEach(p=>p.hidden=p.dataset.projectPanel!==n)}));const y=document.querySelector("#year");if(y)y.textContent=new Date().getFullYear();`);
      zip.file("README.txt","HA HAI DANG - STATIC PORTFOLIO\n\nMo index.html de xem website.\nWebsite nay da duoc xuat ban tinh, khong con cong cu chinh sua.\nSau bai hoc, tai lieu Word goc va trang xem noi dung nam trong assets/docs. Anh ca nhan (neu co) nam trong assets/uploads.\n");
      const blob=await zip.generateAsync({type:"blob"});
      const url=URL.createObjectURL(blob);
      const a=document.createElement("a");a.href=url;a.download="Ha_Hai_Dang_Static_Website.zip";document.body.appendChild(a);a.click();a.remove();
      setTimeout(()=>URL.revokeObjectURL(url),30000);
      if(btn)btn.textContent="✓ Đã xuất website";
    }catch(e){
      alert("Không thể xuất website: "+e.message);
      if(btn)btn.textContent=original||"⇩ Xuất website tĩnh";
    }finally{if(btn)btn.disabled=false;}
  }
  $("#exportStatic")?.addEventListener("click",exportStaticWebsite);

  window.addEventListener("beforeunload",()=>activeUrls.forEach(URL.revokeObjectURL));
})();
