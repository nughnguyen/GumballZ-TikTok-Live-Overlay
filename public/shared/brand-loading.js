/* One clock for launch → independently redrawn assets → assembled brand. No network/API calls. */
(() => {
  'use strict';
  if (window.gumballzBrandLoading) return;
  window.gumballzBrandLoading = true;
  let rocketId = 0;
  const selector = '.gumballz-brand-loader, #app-loading .ring, .tile-spinner, .tile-loading, .skel:not(.skel-line), .cv-anh, .nav-ban-nut';
  const layers = ['base','note','name','live','person'];
  function enhance(el) {
    if (el.dataset.brandMotion) return;
    el.dataset.brandMotion = 'layers-v3';
    if (el.matches('.tile-spinner, .tile-loading, .skel, .cv-anh, .nav-ban-nut')) {
      const loader = document.createElement('span');
      loader.className = 'gumballz-brand-loader ' + (el.matches('.skel-row, .nav-ban-nut') ? 'gumballz-brand-loader--small' : 'gumballz-brand-loader--tile');
      loader.setAttribute('aria-hidden','true');
      if(el.matches('.skel')) {
        el.setAttribute('role','status');
        el.setAttribute('aria-label','Đang tải');
      }
      el.append(loader);
      return;
    }
    const fragment = document.createDocumentFragment();
    const make = cls => { const s=document.createElement('span');s.className=cls;s.setAttribute('aria-hidden','true');fragment.append(s);return s; };
    const smoke = make('gumballz-motion-smoke');
    for(let i=0;i<18;i++) {
      const puff=document.createElement('i');
      const angle=i*Math.PI*2/18;
      puff.style.setProperty('--puff-x', `${Math.cos(angle)*35}%`);
      puff.style.setProperty('--puff-y', `${Math.sin(angle)*22}%`);
      puff.style.setProperty('--puff-size', `${23+(i%4)*3}%`);
      puff.style.setProperty('--puff-color', ['#a8a4df','#736bb4','#c0b1df','#807cbb'][i%4]);
      smoke.append(puff);
    }
    make('gumballz-motion-ground');
    make('gumballz-motion-trail');
    const rocket = make('gumballz-motion-rocket');
    const gradientId = 'gumballz-rocket-body-' + (++rocketId);
    rocket.innerHTML = `<svg viewBox="0 0 100 240" fill="none" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="gumballz-rocket-body" x1="22" y1="70" x2="76" y2="85" gradientUnits="userSpaceOnUse"><stop stop-color="#555775"/><stop offset=".28" stop-color="#d7dcf3"/><stop offset=".52" stop-color="#fff"/><stop offset=".77" stop-color="#b4b2cf"/><stop offset="1" stop-color="#53516d"/></linearGradient>
        <linearGradient id="gumballz-rocket-body-fire" x1="50" y1="155" x2="50" y2="237" gradientUnits="userSpaceOnUse"><stop stop-color="#fff"/><stop offset=".18" stop-color="#d1ddff"/><stop offset=".45" stop-color="#c29aff"/><stop offset=".7" stop-color="#ff91c7" stop-opacity=".8"/><stop offset="1" stop-color="#ff91c7" stop-opacity="0"/></linearGradient>
        <linearGradient id="gumballz-rocket-body-fin" x1="10" y1="110" x2="80" y2="175" gradientUnits="userSpaceOnUse"><stop stop-color="#e4d7ff"/><stop offset=".5" stop-color="#9a8ec2"/><stop offset="1" stop-color="#49465f"/></linearGradient>
      </defs>
      <path d="M36 156Q18 190 50 239Q82 190 64 156" fill="url(#gumballz-rocket-body-fire)"/>
      <path d="M44 156Q36 182 50 214Q64 182 56 156" fill="#f8f2ff" opacity=".9"/>
      <path d="M31 111 7 154 7 175 35 155M69 111 93 154 93 175 65 155" fill="url(#gumballz-rocket-body-fin)"/>
      <path d="M38 155H62L65 169H35Z" fill="#50475f"/>
      <path d="M50 5C30 24 21 65 27 128L35 159H65L73 128C79 65 70 24 50 5Z" fill="url(#gumballz-rocket-body)"/>
      <path d="M50 5Q35 22 30 44L70 44Q65 22 50 5" fill="url(#gumballz-rocket-body-fin)"/>
      <path d="M30 48H70M28 119H72M32 139H68" stroke="#66627f" stroke-opacity=".6" stroke-width="2"/>
      <ellipse cx="50" cy="80" rx="14" ry="17" fill="#a4accb"/>
      <ellipse cx="50" cy="80" rx="11" ry="14" fill="#282740"/>
      <ellipse cx="49" cy="78" rx="8" ry="11" fill="#77b7d9"/>
      <path d="m44 73 8-4" stroke="#e2f9ff" stroke-width="2.5" stroke-linecap="round"/>
      <path d="M50 125 44 157 50 177 56 157Z" fill="url(#gumballz-rocket-body-fin)"/>
      <path d="M35 52Q31 81 35 106" stroke="#fff" stroke-opacity=".5" stroke-width="3" stroke-linecap="round"/>
    </svg>`;
    rocket.innerHTML = rocket.innerHTML.replaceAll('gumballz-rocket-body', gradientId);
    make('gumballz-motion-burst');
    make('gumballz-motion-nebula');
    make('gumballz-motion-planet');
    make('gumballz-motion-orbits');
    const satellites=make('gumballz-motion-satellites');
    for(const [i,symbol] of ['✦','♥','♪','✧','★','♫'].entries()) {
      const satellite=document.createElement('i');
      satellite.textContent=symbol;
      satellite.style.setProperty('--sat-angle',`${i*60}deg`);
      satellite.style.setProperty('--sat-color',['#aaf7ff','#ff9ed6','#b4a2ff'][i%3]);
      satellites.append(satellite);
    }
    const assembly=make('gumballz-motion-assembly');
    for(const name of layers) {
      const layer=document.createElement('span');
      layer.className=`gumballz-logo-layer gumballz-logo-${name}`;
      layer.style.setProperty('--logo-asset',`url('/shared/logo-layers-v3/${name}.png')`);
      if(name==='person') {
        const portrait=document.createElement('img');
        portrait.src='/shared/logo-layers-v3/person.png';
        portrait.alt='';
        portrait.draggable=false;
        layer.append(portrait);
      }
      assembly.append(layer);
    }
    for(const cls of ['badge','star-top','star-bottom','front-orbit']) {
      const decoration=document.createElement('span');
      decoration.className='gumballz-logo-'+cls;
      if(cls==='badge') decoration.innerHTML='<i></i>LIVE';
      assembly.append(decoration);
    }
    el.append(fragment);
  }
  function scan(root) {
    if(root.nodeType !== 1) return;
    if(root.matches(selector)) enhance(root);
    root.querySelectorAll(selector).forEach(enhance);
  }
  // Runs in the head too: initial loading screens and later video/job tiles are both covered.
  const observer = new MutationObserver(records => {
    for(const record of records) for(const node of record.addedNodes) scan(node);
  });
  observer.observe(document.documentElement,{childList:true,subtree:true});
  scan(document.documentElement);
})();
