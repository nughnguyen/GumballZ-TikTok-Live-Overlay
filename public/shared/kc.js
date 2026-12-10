/* Shared KC presentation and the currently authenticated account's wallet. */
(() => {
  'use strict';
  if (window.GumballZKc) return;
  const skip = 'script,style,textarea,input,select,option,svg,code,pre,[contenteditable]:not([contenteditable="false"]),.gumballz-kc-unit,[data-kc-plain]';
  function decorate(node) {
    if (node.nodeType === Node.TEXT_NODE) {
      if (!/\bKC\b/.test(node.data) || !node.parentElement || node.parentElement.closest(skip)) return;
      const fragment = document.createDocumentFragment();
      for (const part of node.data.split(/\b(KC)\b/g)) {
        if (part !== 'KC') { fragment.append(document.createTextNode(part)); continue; }
        const unit = document.createElement('span');
        unit.className = 'gumballz-kc-unit';
        unit.append(document.createTextNode('KC'));
        const diamond = document.createElement('span');
        diamond.className = 'dia gumballz-kc-icon';
        diamond.setAttribute('aria-hidden', 'true');
        unit.append(diamond);
        fragment.append(unit);
      }
      node.replaceWith(fragment);
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE || node.closest(skip)) return;
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    const texts = [];
    while (walker.nextNode()) if (/\bKC\b/.test(walker.currentNode.data)) texts.push(walker.currentNode);
    texts.forEach(decorate);
  }
  new MutationObserver(records => {
    for (const record of records) {
      if (record.type === 'characterData') decorate(record.target);
      else record.addedNodes.forEach(decorate);
    }
  }).observe(document.documentElement, {childList:true, subtree:true, characterData:true});
  decorate(document.documentElement);

  let account = null, vi = null, revision = 0, active = null, lastAttempt = 0;
  function announce({loading = false, error = false} = {}) {
    window.dispatchEvent(new CustomEvent('gumballz-wallet-change', {detail:{account,vi:vi && {...vi},loading,error}}));
  }
  function updateWallet(wallet, owner) {
    if (!account || owner !== account || wallet?.soDu == null) return false;
    const soDu = wallet.soDu;
    if (typeof soDu !== 'number' || !Number.isFinite(soDu) || soDu < 0) return false;
    vi = {soDu};
    revision++;
    announce();
    return true;
  }
  async function refreshWallet() {
    if (!account || active) return;
    const owner = account, version = revision, controller = new AbortController();
    active = controller;
    lastAttempt = Date.now();
    announce({loading:true});
    const timeout = setTimeout(() => controller.abort(), 10000);
    try {
      // Read the existing shared wallet; this GET never creates an AI job or a payment.
      const response = await fetch('/api/hu-qua-ai', {cache:'no-store',signal:controller.signal});
      const data = await response.json();
      if (!response.ok) throw new Error('wallet-unavailable');
      if (owner !== account || version !== revision) return;
      if (!updateWallet(data.vi, owner)) throw new Error('invalid-wallet');
    } catch {
      if (owner === account && version === revision) announce({error:true});
    } finally {
      clearTimeout(timeout);
      if (active === controller) active = null;
    }
  }
  function setAccount(username) {
    const next = typeof username === 'string' && username ? username : null;
    if (next === account) return;
    active?.abort();
    active = null;
    account = next;
    vi = null;
    revision++;
    announce({loading:Boolean(account)});
    if (account) void refreshWallet();
  }
  function openTopUp() {
    const button = document.getElementById('hu-ai-mo-nap');
    if (!button) { location.assign('/likeboard-admin/?napKc=1#hu'); return; }
    // The top-up <dialog> lives inside the gift-jar section. showModal() while that section is
    // hidden (e.g. from the Vào phòng tab) opens an invisible 0px modal that still makes the
    // whole page inert — the app looked frozen (17-10-2026). Switch to the jar section first,
    // and only open once the button is actually rendered.
    if (button.getClientRects().length) { button.click(); return; }
    if (location.hash !== '#hu') location.hash = 'hu';
    let tries = 0;
    const waitShown = () => {
      if (button.getClientRects().length) button.click();
      else if (++tries < 30) requestAnimationFrame(waitShown);
    };
    requestAnimationFrame(waitShown);
  }
  window.GumballZKc = {decorate,setAccount,refreshWallet,updateWallet,openTopUp,get account(){return account;}};
  const resume = () => {
    if (!document.hidden && Date.now() - lastAttempt > 1500) void refreshWallet();
  };
  window.addEventListener('focus', resume);
  document.addEventListener('visibilitychange', resume);
  setInterval(() => { if (!document.hidden) void refreshWallet(); },30000);
})();
