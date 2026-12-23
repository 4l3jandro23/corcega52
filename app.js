/* Córcega 52 · interfaz. Depende de rotation.js (Rotacion), db.js (PisoDB) y config.js (PISO_CONFIG). */
(function(){
  var VERSION = "c52-v9";                  // la misma que en sw.js; se ve en Ajustes
  var R = window.Rotacion, CFG = window.PISO_CONFIG || {};
  var ROOMIES = R.ROOMIES, TASKS = R.TASKS;
  var DEMO = new URLSearchParams(location.search).has("demo");
  var LS_WHO = "piso_who", LS_CODE = "c52_codigo";
  // Para que Mi Espacio (tu otra app, en esta misma web) sepa dónde está esta y pueda enseñar tus turnos en su calendario.
  try{ if(!DEMO) localStorage.setItem("piso_app_url", location.href.replace(/[#?].*$/, "").replace(/[^/]*$/, "")); }catch(e){}

  function pcls(name){ var i=ROOMIES.indexOf(name); return i<0 ? "" : "p"+i; }
  function ini(name){ return name ? name.charAt(0) : "?"; }
  function $(id){ return document.getElementById(id); }
  function el(tag, cls, text){ var e=document.createElement(tag); if(cls) e.className=cls; if(text!=null) e.textContent=text; return e; }
  function safeGet(k){ try{ return localStorage.getItem(k); }catch(e){ return null; } }
  function safeSet(k,v){ try{ localStorage.setItem(k,v); }catch(e){} }
  function safeDel(k){ try{ localStorage.removeItem(k); }catch(e){} }
  function uuid(){
    if(window.crypto && crypto.randomUUID) return crypto.randomUUID();
    var b=crypto.getRandomValues(new Uint8Array(16)); b[6]=(b[6]&15)|64; b[8]=(b[8]&63)|128;
    var h=Array.prototype.map.call(b,function(x){ return (x+256).toString(16).slice(1); }).join("");
    return h.slice(0,8)+"-"+h.slice(8,12)+"-"+h.slice(12,16)+"-"+h.slice(16,20)+"-"+h.slice(20);
  }

  var toastTimer;
  function toast(msg){
    var t=$("toast"); t.textContent=msg; t.classList.add("show");
    clearTimeout(toastTimer); toastTimer=setTimeout(function(){ t.classList.remove("show"); }, 3500);
  }

  // ======================= Animación =======================
  // Cada render construye su trozo de pantalla y patch() lo compara con lo que ya hay: solo toca lo que cambia.
  // Así las transiciones CSS llegan a verse y el eco de Realtime no las corta a medias.
  //   data-k   identifica un elemento entre renders
  //   data-in  cómo aparece: "row" (se despliega, y se pliega al irse) o "fade"
  //   data-v   valor que, al cambiar, lanza el efecto data-fx: "swap" (texto nuevo) o "pop" (tarea marcada)
  var EASE = "cubic-bezier(.2,.8,.2,1)";
  var animated = false;                    // hasta tener los primeros datos no se anima nada
  var reduced = window.matchMedia ? matchMedia("(prefers-reduced-motion: reduce)") : {matches:false};
  function canAnimate(e){ return animated && !reduced.matches && !!e.animate; }

  function rowFrames(e){
    var c=getComputedStyle(e);
    return [
      {height:"0px", paddingTop:"0px", paddingBottom:"0px", borderBottomWidth:"0px", opacity:0, overflow:"hidden"},
      {height:e.offsetHeight+"px", paddingTop:c.paddingTop, paddingBottom:c.paddingBottom, borderBottomWidth:c.borderBottomWidth, opacity:1, overflow:"hidden"}
    ];
  }
  function enter(e){
    var how = e.nodeType===1 && e.getAttribute("data-in");
    if(!how || !canAnimate(e)) return;
    if(how==="row") e.animate(rowFrames(e), {duration:280, easing:EASE});
    else e.animate([{opacity:0, transform:"translateY(4px)"},{opacity:1, transform:"none"}], {duration:260, easing:EASE});
  }
  function leave(e){
    if(e.nodeType!==1 || e.getAttribute("data-in")!=="row" || !canAnimate(e)){ e.remove(); return; }
    var cb=e.querySelector("input"), ticked=cb && cb.checked;
    e.classList.add("leaving");
    // si la acabas de tachar, un instante para ver el tachado antes de plegarse
    e._leaving = e.animate(rowFrames(e).reverse(), {duration:260, delay:ticked?220:0, easing:"ease-in-out", fill:"forwards"});
    e._leaving.onfinish = function(){ e.remove(); };
  }
  function comeBack(e){ e._leaving.onfinish=null; e._leaving.cancel(); e._leaving=null; }
  function effect(e){
    if(!canAnimate(e)) return;
    if(e.getAttribute("data-fx")==="pop"){
      if(e.getAttribute("data-v")!=="1") return;
      e.animate([
        {transform:"scale(.82)", boxShadow:"0 0 0 0 var(--ok)"},
        {transform:"scale(1.12)", offset:.45},
        {transform:"none", boxShadow:"0 0 0 12px transparent"}
      ], {duration:420, easing:"ease-out"});
    } else e.animate([{opacity:0, transform:"translateY(6px)"},{opacity:1, transform:"none"}], {duration:300, easing:EASE});
  }

  function keyOf(n){ return n.nodeType===1 ? n.getAttribute("data-k") : null; }
  function morph(live, next){
    if(live.nodeType!==1){ if(live.nodeValue!==next.nodeValue) live.nodeValue=next.nodeValue; return; }
    var changed = live.getAttribute("data-v")!==next.getAttribute("data-v");
    Array.prototype.slice.call(live.attributes).forEach(function(a){ if(!next.hasAttribute(a.name)) live.removeAttribute(a.name); });
    Array.prototype.forEach.call(next.attributes, function(a){ if(live.getAttribute(a.name)!==a.value) live.setAttribute(a.name, a.value); });
    live.onclick=next.onclick; live.onchange=next.onchange;
    if(live.type==="checkbox") live.checked=next.checked;
    patch(live, next);
    if(changed) effect(live);
  }
  function patch(live, next){
    var wanted={}, byKey={}, news=Array.prototype.slice.call(next.childNodes);
    news.forEach(function(n){ var k=keyOf(n); if(k) wanted[k]=true; });
    Array.prototype.slice.call(live.childNodes).forEach(function(c){
      var k=keyOf(c); if(!k) return;
      if(wanted[k]){ byKey[k]=c; if(c._leaving) comeBack(c); }
      else if(!c._leaving) leave(c);
    });
    var at=live.firstChild;
    function skip(){ while(at && at._leaving) at=at.nextSibling; }
    news.forEach(function(n){
      skip();
      var k=keyOf(n), m = k ? byKey[k] : (at && !keyOf(at) && at.nodeName===n.nodeName ? at : null);
      if(!m){ live.insertBefore(n, at); enter(n); return; }
      if(m===at) at=at.nextSibling; else live.insertBefore(m, at);
      morph(m, n);
    });
    for(skip(); at; skip()){ var gone=at; at=at.nextSibling; gone.remove(); }
  }
  function keyed(e, k, how){ e.setAttribute("data-k",k); if(how) e.setAttribute("data-in",how); return e; }
  function watch(e, v, fx){ e.setAttribute("data-v",v); e.setAttribute("data-fx",fx); return e; }

  // ======================= Estado =======================
  var state = {epoch:R.DEFAULT_EPOCH, checks:{}, swaps:{}, compra:[]};
  var me = safeGet(LS_WHO) || "";
  if(ROOMIES.indexOf(me)<0) me = "";
  var weekKey = R.weekKeyNow();
  var backend = null;

  function assign(monday){ return R.assignFor(monday, state.epoch, state.swaps[monday]); }

  // ======================= Render =======================
  function needMe(){
    if(me) return true;
    var p=$("picker"); p.classList.remove("flash"); void p.offsetWidth; p.classList.add("flash");
    p.scrollIntoView({behavior:reduced.matches?"auto":"smooth", block:"center"}); return false;
  }

  function renderPicker(){
    var p=el("div");
    ROOMIES.forEach(function(n){
      var b=el("button","pill "+pcls(n)+(n===me?" active":""));
      b.type="button"; b.setAttribute("aria-pressed", n===me);
      b.appendChild(el("span","av",ini(n))); b.appendChild(el("span",null,n));
      b.onclick=function(){ me=n; safeSet(LS_WHO,n); renderAll(); };
      p.appendChild(b);
    });
    patch($("picker"), p);
  }

  function renderHeader(cur){
    $("weekLabel").textContent="Semana "+(cur.idx+1)+" de 4";
    $("dateRange").textContent="Del "+R.fmt(weekKey)+" al "+R.fmt(R.addDays(weekKey,6));
  }

  function renderMine(cur){
    var box=el("div");
    if(!me){
      var e=keyed(el("div","mine empty"),"nadie","fade"); e.appendChild(watch(el("h2",null,"¿Quién eres?"),"","swap"));
      e.appendChild(el("p",null,"Toca tu nombre y verás aquí lo que te toca. Solo hace falta una vez en cada móvil."));
      box.appendChild(e); patch($("mine"), box); return;
    }
    var mine=TASKS.filter(function(t){ return cur.who[t.key]===me; });
    var pending=mine.filter(function(t){ return !state.checks[t.key]; });
    var card=keyed(el("div","mine "+pcls(me)),"yo","fade");
    var title = !mine.length ? "Esta semana estás libre, "+me+" 🎉"
              : !pending.length ? "Todo hecho esta semana 👏"
              : "Hola "+me+", te toca";
    card.appendChild(watch(el("h2",null,title),title,"swap"));
    if(mine.length){
      var list=keyed(el("div","list"),"list");
      mine.forEach(function(t){ list.appendChild(keyed(el("span","tag"+(state.checks[t.key]?" done":""), t.icon+" "+t.zone),t.key,"fade")); });
      card.appendChild(list);
    }
    var nexts=[];
    TASKS.forEach(function(t){
      for(var w=1; w<=8; w++){ var m=R.addWeeks(weekKey,w); if(assign(m).who[t.key]===me){ nexts.push({t:t,m:m}); break; } }
    });
    nexts.sort(function(a,b){ return a.m<b.m ? -1 : a.m>b.m ? 1 : 0; });
    if(nexts.length){
      var nx=keyed(el("div","next"),"next"); nx.appendChild(el("b",null,"Próximo: "));
      nx.appendChild(document.createTextNode(nexts.map(function(n){ return n.t.short+" el "+R.fmt(n.m); }).join(", ")));
      card.appendChild(nx);
    }
    box.appendChild(card); patch($("mine"), box);
  }

  var openSwap = null;   // tarea con el selector de cambio abierto (sobrevive a los re-render)
  function renderTasks(cur){
    var box=el("div");
    TASKS.forEach(function(t){
      var who=cur.who[t.key], done=state.checks[t.key];
      var row=el("div","task "+pcls(who)+(done?" done":"")+(openSwap===t.key?" swapping":""));
      var main=el("div","main");
      main.appendChild(el("div","ico",t.icon));
      var txt=el("div","txt"); txt.appendChild(el("div","zone",t.zone));
      var w=watch(el("div","who",who),who,"swap");
      if(me && who===me) w.appendChild(el("span","you","Tú"));
      if(cur.swapped[t.key]) w.appendChild(el("span","sw","cambio"));
      txt.appendChild(w); main.appendChild(txt);
      var chk=watch(el("button","check"),done?"1":"0","pop"); chk.type="button";
      chk.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path pathLength="1" d="M6 12.5l4 4 8-9"/></svg>';
      chk.setAttribute("aria-label", (done?"Desmarcar ":"Marcar hecho: ")+t.zone);
      chk.setAttribute("aria-pressed", !!done);
      chk.onclick=function(){ if(needMe()) toggleCheck(t.key); };
      main.appendChild(chk); row.appendChild(main);

      var sub=el("div","sub");
      if(done) sub.appendChild(keyed(el("span","by","Hecho por "+done.by+", "+R.ago(done.at)),"by","fade"));
      var sl=keyed(el("button","swap-link","Cambiar turno"),"swap"); sl.type="button";
      sl.setAttribute("aria-expanded", openSwap===t.key);
      sl.onclick=function(){ openSwap = openSwap===t.key ? null : t.key; renderAll(); };
      sub.appendChild(sl); row.appendChild(sub);

      var chips=el("div","chips"), chipsIn=el("div","chips-in");
      (t.key==="lavabo" ? R.LAVABO : t.key==="bano2" ? R.BANO2 : ROOMIES).forEach(function(n){
        var c=el("button","chip "+pcls(n)+(n===who?" current":""),n); c.type="button";
        c.onclick=function(){ openSwap=null; setSwap(t.key, n, cur.base[t.key]); };
        chipsIn.appendChild(c);
      });
      chips.appendChild(chipsIn); row.appendChild(chips);
      box.appendChild(row);
    });
    patch($("tasks"), box);

    var txt="🧹 Turnos del piso, semana del "+R.fmt(weekKey)+"\n"+TASKS.map(function(t){
      return t.icon+" "+t.zone+": "+cur.who[t.key]+(state.checks[t.key]?" ✅":"");
    }).join("\n");
    $("waBtn").href="https://wa.me/?text="+encodeURIComponent(txt);
  }

  function renderCompra(){
    var list=el("div");
    var items=state.compra.slice().sort(function(a,b){ return (a.at||0)-(b.at||0); });
    if(!items.length) list.appendChild(keyed(el("div","empty-msg","No falta nada por ahora ✨"),"empty","row"));
    items.forEach(function(it){
      var row=keyed(el("label","buy"),it.id,"row");
      var cb=document.createElement("input"); cb.type="checkbox";
      cb.setAttribute("aria-label","Comprado: "+it.text);
      cb.onchange=function(){ removeItem(it.id); };
      row.appendChild(cb); row.appendChild(el("span","what",it.text));
      if(it.by){ var b=el("span","by "+pcls(it.by),ini(it.by)); b.title="Lo apuntó "+it.by; row.appendChild(b); }
      list.appendChild(row);
    });
    patch($("buyList"), list);
  }

  function renderCal(){
    var body=el("tbody");
    for(var w=0; w<6; w++){
      var m=R.addWeeks(weekKey,w), a=assign(m);
      var tr=el("tr", w===0?"now":null);
      tr.appendChild(el("td",null,w===0?"Esta":R.fmt(m)));
      TASKS.forEach(function(t){
        var n=a.who[t.key], td=el("td", me?null:"noone");
        var d=el("span","dot "+pcls(n)+(me&&n===me?" me":"")+(a.swapped[t.key]?" swapped":""),ini(n));
        watch(d,n,"swap"); d.title=n+(a.swapped[t.key]?" (cambio con "+a.swapped[t.key]+")":""); td.appendChild(d); tr.appendChild(td);
      });
      body.appendChild(tr);
    }
    patch($("calBody"), body);
  }

  function renderAll(){
    var cur=assign(weekKey);
    renderPicker(); renderHeader(cur); renderMine(cur); renderTasks(cur); renderCompra(); renderCal();
    var ep=$("epochInput"); if(document.activeElement!==ep) ep.value=state.epoch;
  }

  // ======================= Conexión =======================
  var status = "connecting";
  function setSync(s){
    status = s;
    var box=$("sync");
    var txt = backend && backend.demo ? (s==="online" ? "Modo demo" : "Conectando…")
            : s==="online" ? "Sincronizado" : s==="offline" ? "Sin conexión" : "Conectando…";
    box.className = "sync" + (s==="online" ? " on" : s==="offline" ? " off" : " connecting");
    box.lastChild.textContent = txt;
  }

  function applySnapshot(d){
    state.epoch = d.epoch || R.DEFAULT_EPOCH;
    var c={}; (d.checks||[]).forEach(function(r){ if(r.week===weekKey) c[r.task]={by:r.done_by, at:Date.parse(r.done_at)}; });
    state.checks = c;
    var s={}; (d.swaps||[]).forEach(function(r){ (s[r.week]=s[r.week]||{})[r.task]=r.person; });
    state.swaps = s;
    state.compra = (d.compra||[]).map(function(r){ return {id:r.id, text:r.text, by:r.added_by, at:Date.parse(r.created_at)}; });
  }

  var loadSeq = 0;
  function resync(){
    var seq = ++loadSeq, wk = weekKey;
    return backend.load(wk).then(function(d){
      if(seq!==loadSeq || wk!==weekKey) return;
      applySnapshot(d); setSync("online"); renderAll();
      if(!animated){                       // primeros datos: se colocan sin animar y solo se aclara la pantalla
        void document.body.offsetWidth;
        document.body.classList.remove("first-load"); animated = true;
      }
    }).catch(function(e){
      if(seq!==loadSeq) return;
      console.warn("No se pudo cargar", e);
      setSync("offline"); backend.retrySoon();
    });
  }

  // Cambio que llega por Realtime (de otro móvil o el eco del nuestro)
  function onChange(table, type, row, old){
    row = row || {}; old = old || {};
    var del = type==="DELETE";
    if(table==="checks"){
      var r = del ? old : row;
      if(!r.week || !r.task){ resync(); return; }
      if(r.week!==weekKey) return;
      if(del) delete state.checks[r.task];
      else state.checks[r.task] = {by:row.done_by, at:Date.parse(row.done_at)};
    } else if(table==="swaps"){
      var s = del ? old : row;
      if(!s.week || !s.task){ resync(); return; }
      if(del){ if(state.swaps[s.week]) delete state.swaps[s.week][s.task]; }
      else (state.swaps[s.week]=state.swaps[s.week]||{})[s.task]=s.person;
    } else if(table==="compra"){
      var id = del ? old.id : row.id;
      if(!id){ resync(); return; }
      state.compra = state.compra.filter(function(x){ return x.id!==id; });
      if(!del) state.compra.push({id:row.id, text:row.text, by:row.added_by, at:Date.parse(row.created_at)});
    } else if(table==="config"){
      if(!del && row.epoch) state.epoch = row.epoch;
    }
    renderAll();
  }

  // ======================= Acciones (optimistas: se ven al momento y se deshacen si falla) =======================
  function save(promise, undo){
    renderAll();
    promise.catch(function(e){
      console.warn("No se pudo guardar", e);
      undo(); renderAll();
      toast(status==="online" ? "No se ha podido guardar. Inténtalo otra vez." : "Sin conexión: no se ha guardado.");
      resync();
    });
  }

  function toggleCheck(key){
    var prev = state.checks[key];
    if(prev){
      delete state.checks[key];
      save(backend.clearCheck(weekKey, key), function(){ state.checks[key]=prev; });
    } else {
      state.checks[key] = {by:me, at:Date.now()};
      save(backend.setCheck(weekKey, key, me), function(){ delete state.checks[key]; });
    }
  }

  function setSwap(key, person, base){
    var wk = weekKey, sw = state.swaps[wk] = state.swaps[wk] || {}, prev = sw[key];
    if(person===base){
      if(!prev){ renderAll(); return; }
      delete sw[key];
      save(backend.clearSwap(wk, key), function(){ sw[key]=prev; });
    } else {
      sw[key] = person;
      save(backend.setSwap(wk, key, person), function(){ if(prev) sw[key]=prev; else delete sw[key]; });
    }
  }

  function addItem(){
    var inp=$("addInput"), v=inp.value.trim();
    if(!v || !needMe()) return;
    var it = {id:uuid(), text:v.slice(0,60), by:me, at:Date.now()};
    state.compra.push(it); inp.value="";
    save(backend.addItem(it.id, it.text, me), function(){
      state.compra = state.compra.filter(function(x){ return x.id!==it.id; });
      if(!inp.value) inp.value = it.text;
    });
  }

  function removeItem(id){
    var it = state.compra.filter(function(x){ return x.id===id; })[0];
    if(!it) return;
    state.compra = state.compra.filter(function(x){ return x.id!==id; });
    save(backend.removeItem(id), function(){ state.compra.push(it); });
  }

  // ======================= Arranque de la app =======================
  function startApp(){
    $("gate").hidden = true; $("app").hidden = false;
    document.addEventListener("touchstart", function(){}, {passive:true});   // sin esto iOS no aplica :active al tocar
    document.body.classList.add("first-load");
    backend = DEMO ? window.PisoDB.DemoBackend() : window.PisoDB.SupabaseBackend(CFG);
    renderAll(); setSync("connecting"); $("version").textContent = "Versión " + VERSION;

    $("addBtn").addEventListener("click", addItem);
    $("addInput").addEventListener("keydown", function(e){ if(e.key==="Enter"){ e.preventDefault(); addItem(); } });
    $("saveEpoch").addEventListener("click", function(){
      var v=$("epochInput").value; if(!v) return;
      if(R.mondayOf(v)!==v){ toast("Tiene que ser un lunes."); return; }
      var prev=state.epoch; state.epoch=v;
      save(backend.setEpoch(v), function(){ state.epoch=prev; });
      toast("Guardado para todos.");
    });
    $("resetChecks").addEventListener("click", function(){
      if(!confirm("¿Desmarcar todas las tareas de esta semana para todo el piso?")) return;
      var prev=state.checks; state.checks={};
      save(backend.clearWeek(weekKey), function(){ state.checks=prev; });
    });
    $("forgetCode").addEventListener("click", function(){
      if(!confirm("Se pedirá el código otra vez al abrir la app en este móvil.")) return;
      safeDel(LS_CODE); location.reload();
    });

    backend.start({
      onChange:onChange,
      onStatus:setSync,
      onSubscribed:resync      // al (re)conectar se recarga todo, por si algo cambió mientras tanto
    });

    // Cambio de semana con la app abierta (lunes a las 00:00 hora de España)
    function checkWeek(){
      var wk = R.weekKeyNow();
      if(wk!==weekKey){ weekKey=wk; state.checks={}; openSwap=null; renderAll(); resync(); }
    }
    setInterval(checkWeek, 60000);

    // iPhone congela las PWA en segundo plano y el websocket muere: al volver, reconectar
    var hiddenAt = 0;
    document.addEventListener("visibilitychange", function(){
      if(document.hidden){ hiddenAt = Date.now(); return; }
      checkWeek();
      if(Date.now()-hiddenAt > 20000 || status!=="online") backend.reconnect();
      else resync();
    });
    window.addEventListener("online", function(){ backend.reconnect(); });
    window.addEventListener("offline", function(){ setSync("offline"); });
  }

  // ======================= Puerta: código del piso =======================
  function sha256(text){
    return crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)).then(function(buf){
      return Array.prototype.map.call(new Uint8Array(buf), function(b){ return (b+256).toString(16).slice(1); }).join("");
    });
  }
  function codeHash(code){ return sha256("corcega52:" + code.trim().toLowerCase()); }

  function showGate(mode){
    $("app").hidden = true; $("gate").hidden = false;
    $("sync").className = "sync"; $("sync").lastChild.textContent = "Bloqueado";
    $("weekLabel").textContent = "Semana " + (R.cycleIndex(weekKey, R.DEFAULT_EPOCH)+1) + " de 4";
    var form=$("gateForm"), inp=$("gateInput"), msg=$("gateMsg");
    if(mode==="noconfig"){
      $("gateTitle").textContent = "Falta configurar";
      $("gateText").textContent = "Rellena SUPABASE_URL y SUPABASE_ANON_KEY en config.js (mira el README).";
      form.hidden = true; return;
    }
    if(mode==="nolib"){
      $("gateTitle").textContent = "Sin conexión";
      $("gateText").textContent = "No se ha podido cargar la app. Comprueba la conexión y vuelve a abrirla.";
      form.hidden = true; return;
    }
    if(mode==="insecure"){
      $("gateTitle").textContent = "Ábrela desde un servidor";
      $("gateText").textContent = "La app necesita https o localhost. Mira el README para probarla en local.";
      form.hidden = true; return;
    }
    if(mode==="setup"){
      $("gateTitle").textContent = "Elige el código del piso";
      $("gateText").textContent = "Aún no hay código en config.js. Escribe el que queráis usar (no distingue mayúsculas) y te daré la línea para pegar.";
      $("gateBtn").textContent = "Generar";
      inp.type = "text";
    }
    form.addEventListener("submit", function(e){
      e.preventDefault();
      var code = inp.value.trim(); msg.textContent = "";
      if(!code){ inp.focus(); return; }
      codeHash(code).then(function(h){
        if(mode==="setup"){
          $("gateLine").textContent = 'CODIGO_PISO_SHA256: "' + h + '"';
          $("gateOut").hidden = false; return;
        }
        if(h === CFG.CODIGO_PISO_SHA256.toLowerCase()){ safeSet(LS_CODE, code); startApp(); }
        else { msg.textContent = "Ese código no es. Pregunta en el grupo del piso."; inp.select();
          if(!reduced.matches && form.animate) form.animate(
            [0,-7,6,-4,2,0].map(function(x){ return {transform:"translateX("+x+"px)"}; }), {duration:340, easing:"ease-out"}); }
      });
    });
    $("gateCopy").addEventListener("click", function(){
      var t=$("gateLine").textContent;
      (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function(){ toast("Copiado"); }, function(){ toast("Mantén pulsado el texto para copiarlo"); });
    });
    setTimeout(function(){ inp.focus(); }, 50);
  }

  function boot(){
    if(DEMO){ startApp(); return; }
    if(!CFG.SUPABASE_URL || !CFG.SUPABASE_ANON_KEY){ showGate("noconfig"); return; }
    if(!window.supabase){ showGate("nolib"); return; }
    if(!window.crypto || !crypto.subtle){ showGate("insecure"); return; }
    if(!CFG.CODIGO_PISO_SHA256){ showGate("setup"); return; }
    var saved = safeGet(LS_CODE);
    if(!saved){ showGate("code"); return; }
    codeHash(saved).then(function(h){
      if(h === CFG.CODIGO_PISO_SHA256.toLowerCase()) startApp();
      else { safeDel(LS_CODE); showGate("code"); }     // el código cambió en config.js
    });
  }

  // Aviso "añádela a la pantalla de inicio": solo en iPhone/iPad con Safari y sin instalar
  (function(){
    var ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform==="MacIntel" && navigator.maxTouchPoints>1);
    var installed = navigator.standalone || (window.matchMedia && matchMedia("(display-mode: standalone)").matches);
    if(!ios || installed || safeGet("c52_tip_off")) return;
    $("installTip").hidden = false;
    $("installClose").addEventListener("click", function(){ $("installTip").hidden = true; safeSet("c52_tip_off","1"); });
  })();

  if("serviceWorker" in navigator && (location.protocol==="https:" || location.hostname==="localhost" || location.hostname==="127.0.0.1")){
    // Versión nueva recién instalada: recargar una vez para verla ya, salvo que estés escribiendo
    var hadVersion = !!navigator.serviceWorker.controller, reloaded = false;
    navigator.serviceWorker.addEventListener("controllerchange", function(){
      if(!hadVersion || reloaded || /^(INPUT|TEXTAREA)$/.test((document.activeElement||{}).tagName)) return;
      reloaded = true; location.reload();
    });
    navigator.serviceWorker.register("sw.js", {updateViaCache:"none"}).then(function(reg){
      // El iPhone puede tener la app días abierta en segundo plano: al volver, mirar si hay versión nueva
      document.addEventListener("visibilitychange", function(){ if(!document.hidden) reg.update().catch(function(){}); });
    }).catch(function(e){ console.warn("SW", e); });
  }
  boot();
})();
