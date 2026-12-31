const feed = 'https://raw.githubusercontent.com/bibek-cse/chessmate/public-shorts/shorts.json';
const channel = 'https://www.youtube.com/@ChessMateAI/shorts';

export function showShorts(main) {
  const events = new AbortController();
  const {signal} = events;
  main.innerHTML = `<section class="shorts">
    <div class="short-head"><h1>Shorts</h1><a href="${channel}" target="_blank" rel="noopener">@ChessMateAI ↗</a></div>
    <div class="short-status card" role="status">
      <img src="icons/mark.svg" alt="" width="62" height="62">
      <h2>ChessMate AI</h2><p class="muted">Checking for new Shorts…</p>
      <button class="btn sm" hidden>Refresh</button>
      <a class="btn green" href="${channel}" target="_blank" rel="noopener">Open YouTube ↗</a>
    </div>
    <div class="short-body" hidden>
      <div class="short-player"></div>
      <div class="short-library"><h2>Choose a Short</h2><div class="short-list"></div></div>
    </div>
  </section>`;
  const status=main.querySelector('.short-status'), refresh=status.querySelector('button');
  const body=main.querySelector('.short-body'), player=main.querySelector('.short-player');
  const list=main.querySelector('.short-list');
  let rows=[], busy=false;
  function play(index) {
    const ids=rows.slice(index).concat(rows.slice(0,index)).map(row=>row.id);
    const frame=document.createElement('iframe');
    const params=new URLSearchParams({autoplay:1,mute:1,playsinline:1,controls:1,loop:1,
      playlist:ids.length===1?ids[0]:ids.slice(1).join(','),rel:0});
    frame.src='https://www.youtube-nocookie.com/embed/'+ids[0]+'?'+params;
    frame.title='ChessMate AI Shorts playlist';
    frame.referrerPolicy='strict-origin-when-cross-origin';
    frame.allow='autoplay; encrypted-media; picture-in-picture; fullscreen';
    frame.allowFullscreen=true;
    player.replaceChildren(frame);
  }
  function message(text) {
    status.querySelector('p').textContent=text;
    refresh.hidden=false;
  }
  async function update() {
    if (signal.aborted || busy || document.hidden) return;
    busy=true;
    refresh.disabled=true;
    const controller=new AbortController();
    const cancel=()=>controller.abort();
    signal.addEventListener('abort',cancel,{once:true});
    const timeout=setTimeout(cancel,12000);
    try {
      if (!navigator.onLine) throw Error('offline');
      const response=await fetch(feed,{signal:controller.signal,cache:'no-store',credentials:'omit'});
      if(!response.ok) throw Error('feed');
      const data=await response.json();
      if(signal.aborted) return;
      rows=data.filter(v=>/^[a-zA-Z0-9_-]{11}$/.test(v?.id) && typeof v.title==='string').slice(0,40);
      if(!rows.length){
        player.replaceChildren(); body.hidden=true; status.hidden=false;
        message('The next puzzle will play here once it’s public.'); return;
      }
      status.hidden=true; body.hidden=false;
      list.replaceChildren();
      rows.forEach((row,i)=>{
        const item=document.createElement('div'), button=document.createElement('button'), link=document.createElement('a');
        button.textContent='▶  '+row.title.replace(/\s*#shorts$/i,'');
        button.onclick=()=>{play(i);window.scrollTo(0,0);};
        link.href='https://www.youtube.com/shorts/'+row.id;
        link.target='_blank'; link.rel='noopener'; link.textContent='↗';
        link.setAttribute('aria-label','Open on YouTube: '+row.title);
        item.append(button,link); list.append(item);
      });
      if(!player.firstChild || !rows.some(row=>player.firstChild.src.includes('/embed/'+row.id+'?'))) play(0);
    } catch {
      if(!signal.aborted && !player.firstChild) {
        body.hidden=true; status.hidden=false;
        message(navigator.onLine?'Couldn’t load the playlist. Try again or open YouTube.':'Connect to the internet to watch Shorts.');
      }
    } finally {
      clearTimeout(timeout); signal.removeEventListener('abort',cancel);
      refresh.disabled=false; busy=false;
    }
  }
  refresh.onclick=update;
  window.addEventListener('online',update,{signal});
  document.addEventListener('visibilitychange',()=>{if(document.hidden) player.replaceChildren();else update();},{signal});
  const timer=setInterval(update, 5*60*1000);
  update();
  return ()=>{events.abort();clearInterval(timer);player.replaceChildren();};
}
