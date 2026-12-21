// Interactive Web Mercator map. Coordinates are WGS84.
class TravelMap {
  constructor(element, onSelect) {
    this.el = element; this.onSelect = onSelect; this.center = [37.795, 128.914];
    this.zoom = 13; this.points = []; this.drag = null; this.kakao = null;
    this.tileNodes = new Map(); this.tileTimer = null; this.tileBlocked = false;
    this.tiles = document.createElement('div'); this.tiles.className = 'tile-layer';
    this.markers = document.createElement('div'); this.markers.className = 'marker-layer';
    this.routeLayer=document.createElementNS('http://www.w3.org/2000/svg','svg');
    this.routeLayer.classList.add('map-route-layer');
    this.paths=[];
    element.append(this.tiles, this.routeLayer, this.markers);
    element.addEventListener('pointerdown', e => {
      if (this.kakao || e.target.closest('button')) return;
      this.drag = {x:e.clientX, y:e.clientY, origin:this.project(this.center)};
      element.setPointerCapture(e.pointerId); element.classList.add('dragging');
    });
    element.addEventListener('pointermove', e => {
      if (!this.drag) return;
      this.center = this.unproject([this.drag.origin[0] - e.clientX + this.drag.x, this.drag.origin[1] - e.clientY + this.drag.y]);
      this.render();
    });
    const stop = () => { this.drag = null; element.classList.remove('dragging'); };
    element.addEventListener('pointerup', e=>{
      const drag=this.drag;
      const isClick=drag&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<6;
      stop();
      if(isClick&&this.onCoordinate){
        const rect=element.getBoundingClientRect(),center=this.project(this.center);
        const [lat,lng]=this.unproject([center[0]+e.clientX-rect.left-rect.width/2,center[1]+e.clientY-rect.top-rect.height/2]);
        this.onCoordinate({lat,lng});
      }
    });
    element.addEventListener('pointercancel', stop);
    element.addEventListener('wheel', e => { if (this.kakao) return; e.preventDefault(); if(Date.now() - (this.lastWheel || 0) > 250) {this.changeZoom(e.deltaY < 0 ? 1 : -1); this.lastWheel = Date.now();} }, {passive:false});
    new ResizeObserver(() => {
      if(this.kakao)this.kakao.relayout();
      else this.render();
    }).observe(element);
    this.render();
  }
  project([lat,lng]) {
    const scale = 256 * 2 ** this.zoom, sin = Math.sin(Math.max(-85,Math.min(85,lat))*Math.PI/180);
    return [(lng+180)/360*scale, (0.5-Math.log((1+sin)/(1-sin))/(4*Math.PI))*scale];
  }
  unproject([x,y]) {
    const scale = 256 * 2 ** this.zoom;
    return [Math.atan(Math.sinh(Math.PI*(1-2*Math.max(0,Math.min(scale,y))/scale)))*180/Math.PI, x/scale*360-180];
  }
  changeZoom(delta) {
    if (this.kakao) { this.kakao.setLevel(Math.max(1,Math.min(14,this.kakao.getLevel()-delta))); return; }
    this.zoom = Math.max(5,Math.min(18,this.zoom+delta)); this.render();
  }
  focus(lat,lng,zoom=13) {
    this.center = [Number(lat),Number(lng)]; this.zoom = zoom;
    if(this.kakao) { this.kakao.setCenter(new kakao.maps.LatLng(lat,lng)); this.kakao.setLevel(Math.max(1,16-zoom)); }
    else this.render();
  }
  setPoints(points) {this.points = points; this.render();}
  setPaths(paths=[]) {this.paths=paths;this.render();}
  getCenter() {
    if(this.kakao){const p=this.kakao.getCenter();return [p.getLat(),p.getLng()];}
    return [...this.center];
  }
  fit(points) {
    if(!points.length) return;
    const lat = points.reduce((s,p)=>s+Number(p.lat),0)/points.length, lng = points.reduce((s,p)=>s+Number(p.lng),0)/points.length;
    this.zoom = 12;
    while(this.zoom > 5) {
      const c=this.project([lat,lng]);
      if(points.every(p=>{const a=this.project([p.lat,p.lng]);return Math.abs(a[0]-c[0])<this.el.clientWidth*.38 && Math.abs(a[1]-c[1])<this.el.clientHeight*.32;})) break;
      this.zoom--;
    }
    this.focus(lat,lng,this.zoom);
  }
  render() {
    if(this.kakao) {this.renderKakao(); return;}
    const w=this.el.clientWidth,h=this.el.clientHeight; if(!w || !h) return;
    const c=this.project(this.center), left=c[0]-w/2, top=c[1]-h/2;
    this.renderTiles(left, top, w, h);
    this.routeLayer.replaceChildren();
    this.routeLayer.setAttribute('viewBox',`0 0 ${w} ${h}`);
    for(const path of this.paths){
      const points=path.map(p=>this.project([p.lat,p.lng])).map(([x,y])=>`${x-left},${y-top}`).join(' ');
      if(!points)continue;
      const line=document.createElementNS('http://www.w3.org/2000/svg','polyline');
      for(const [k,v] of Object.entries({points,fill:'none',stroke:'#28765d','stroke-width':5,'stroke-linecap':'round','stroke-linejoin':'round'}))line.setAttribute(k,v);
      this.routeLayer.append(line);
    }
    this.markers.replaceChildren();
    for(const p of this.points) {
      const a=this.project([p.lat,p.lng]), x=a[0]-left,y=a[1]-top;
      if(x < -50 || y < -50 || x>w+50 || y>h+50) continue;
      const b=document.createElement('button'); b.className='pin-wrap'; b.title=p.name;
      b.style.left=`${x}px`;b.style.top=`${y}px`;
      const pin=document.createElement('div');pin.className=`map-marker ${p.active?'active':''} ${p.kind==='place'?'place-pin':''} ${p.thumbLevel?'thumb-pin thumb-'+p.thumbLevel:''}`;
      const s=document.createElement('span');s.textContent=p.markerLabel|| (p.kind==='place'?'☕':'✦');pin.append(s);b.append(pin);
      if(p.active||p.thumbLevel){const label=document.createElement('div');label.className='pin-label';label.textContent=(p.active?p.name+' · ':'')+(p.thumbLevel?'👍 '+p.thumbCountText:'');b.append(label);}
      b.addEventListener('click',()=>this.onSelect(p));this.markers.append(b);
    }
  }
  renderTiles(left, top, width, height) {
    if (location.protocol === 'file:') {
      const label = this.el.parentElement.querySelector('.offline-label');
      if (label) label.textContent = '실제 지도는 서버 주소에서 열어 주세요';
      return;
    }
    const n = 2 ** this.zoom, visible = new Set();
    for (let y = Math.floor(top / 256); y <= Math.floor((top + height) / 256); y++) {
      if (y < 0 || y >= n) continue;
      for (let x = Math.floor(left / 256); x <= Math.floor((left + width) / 256); x++) {
        const key = this.zoom + '/' + x + '/' + y;
        visible.add(key);
        let img = this.tileNodes.get(key);
        if (!img) {
          img = document.createElement('img');
          img.alt = ''; img.draggable = false;
          img.dataset.src = 'https://tile.openstreetmap.org/' + this.zoom + '/' + ((x % n + n) % n) + '/' + y + '.png';
          this.tileNodes.set(key, img); this.tiles.append(img);
        }
        img.style.transform = 'translate(' + (x * 256 - left) + 'px,' + (y * 256 - top) + 'px)';
      }
    }
    for (const [key, img] of this.tileNodes) {
      if (!visible.has(key)) { img.remove(); this.tileNodes.delete(key); }
    }
    this.el.classList.toggle('has-tiles', [...this.tileNodes.values()].some(img => img.classList.contains('loaded')));
    if (!this.tileTimer && !this.tileBlocked) {
      this.tileTimer = setTimeout(() => {
        this.tileTimer = null;
        if (this.kakao) return;
        for (const img of this.tileNodes.values()) {
          if (img.getAttribute('src')) continue;
          img.onload = () => {
            if (!img.isConnected || this.kakao) return;
            img.classList.add('loaded'); this.el.classList.add('has-tiles');
          };
          img.onerror = () => {
            if (!img.isConnected) return;
            this.tileBlocked = true;
            const label = this.el.parentElement.querySelector('.offline-label');
            if (label) {
              label.textContent = '지도 연결 실패 · ';
              const link = document.createElement('a');
              link.href = 'https://www.openstreetmap.org/#map=' + this.zoom + '/' + this.center[0] + '/' + this.center[1];
              link.target = '_blank'; link.rel = 'noopener'; link.textContent = 'OpenStreetMap 열기';
              label.append(link);
            }
          };
          img.src = img.dataset.src;
        }
      }, 120);
    }
  }
  enableKakao() {
    if(!window.kakao?.maps?.Map) return false;
    this.tiles.replaceChildren();this.tileNodes.clear();this.markers.replaceChildren();
    const canvas=document.createElement('div');
    canvas.className='kakao-canvas';
    this.el.append(canvas);
    try {
      this.kakao=new kakao.maps.Map(canvas,{center:new kakao.maps.LatLng(...this.center),level:Math.max(1,16-this.zoom)});
    } catch {
      canvas.remove();return false;
    }
    this.el.classList.add('kakao-map');
    kakao.maps.event.addListener(this.kakao,'click',e=>{
      if(this.onCoordinate)this.onCoordinate({lat:e.latLng.getLat(),lng:e.latLng.getLng()});
    });
    this.renderKakao();return true;
  }
  renderKakao() {
    if(!this.kakao) return;
    for(const line of this.routeLines||[])line.setMap(null);
    this.routeLines=[];
    for(const path of this.paths){
      if(path.length<2)continue;
      const line=new kakao.maps.Polyline({map:this.kakao,path:path.map(p=>new kakao.maps.LatLng(p.lat,p.lng)),strokeWeight:5,strokeColor:'#28765d',strokeOpacity:0.9});
      this.routeLines.push(line);
    }
    for(const overlay of this.overlays||[]) overlay.setMap(null);
    this.overlays=[];
    for(const p of this.points) {
      const b=document.createElement('button');b.className=`kakao-pin ${p.active?'chosen':''} ${p.thumbLevel?'thumb-pin thumb-'+p.thumbLevel:''}`;b.textContent=p.name+(p.thumbLevel?' · 👍 '+p.thumbCountText:'');
      b.addEventListener('click',e=>{e.stopPropagation();this.onSelect(p);});
      const overlay=new kakao.maps.CustomOverlay({position:new kakao.maps.LatLng(p.lat,p.lng),content:b, yAnchor:1});
      overlay.setMap(this.kakao);this.overlays.push(overlay);
    }
  }
}
