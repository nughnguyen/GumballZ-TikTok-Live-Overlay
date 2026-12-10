/* Editable dimensional typography. No rasterized glyphs, fonts, or network calls. */
(function(){
  'use strict';
  const NS='http://www.w3.org/2000/svg';
  const measuring=document.createElement('canvas').getContext('2d');
  const cache=new WeakMap();let sequence=0;
  const fonts={rounded:'"Arial Rounded MT Bold", "Segoe UI Black", Arial, sans-serif',serif:'"Times New Roman", Georgia, serif',modern:'"Segoe UI", Arial, sans-serif'};
  const themes={
    noel:{font:'rounded',depth:4.2,dx:1,rim:['#ffffff','#ffe3e3','#9a1020','#ffd27a'],face:[[0,'#ff9a9a'],[.25,'#f2343f'],[.47,'#ffd9d9'],[.53,'#e3212f'],[.8,'#a80f1e'],[1,'#ff6a6a']],edge:['#c81e2c','#7d0b16','#3f040a'],shade:'#2b0207',light:'#ffffff',texture:'soft'},
    halloween:{font:'serif',depth:4.6,dx:1.3,rim:['#fff5c9','#ffb55f','#77388c','#ffd899'],face:[[0,'#fff5d4'],[.23,'#ffdca0'],[.48,'#ffa842'],[.54,'#fff4c5'],[.8,'#d7661b'],[1,'#ffc875']],edge:['#cc7b35','#84354a','#351849'],shade:'#17081f',light:'#fff4d2',texture:'metal'},
    cute:{font:'rounded',depth:5.8,dx:1.1,rim:['#fff9ff','#fbd9ff','#c778dd','#f7c6ff'],face:[[0,'#ffffff'],[.22,'#e1faff'],[.49,'#b8eaff'],[.68,'#75bfff'],[1,'#daeaff']],edge:['#cf91ea','#9264c1','#693b9c'],shade:'#47246d',light:'#ffffff',texture:'soft'},
    luxury:{font:'serif',depth:4.6,dx:1.7,rim:['#fff8d9','#eaca71','#835015','#ffe6a0'],face:[[0,'#fff9ce'],[.18,'#fff0ad'],[.42,'#c99737'],[.49,'#fffbd8'],[.56,'#f8d876'],[.79,'#b6781d'],[1,'#f8dfa0']],edge:['#edbd57','#a16a20','#593a10'],shade:'#0e190e',light:'#fffde4',texture:'metal'},
    mystical:{font:'modern',depth:6.2,dx:1.2,rim:['#ffffff','#b9eeff','#2e83c2','#d5f4ff'],face:[[0,'#ffffff'],[.22,'#ddfaff'],[.45,'#a5d9ff'],[.5,'#f9ffff'],[.73,'#80b8ee'],[1,'#c4eeff']],edge:['#8dcbf2','#356fbb','#1e3669'],shade:'#03162f',light:'#ffffff',texture:'crystal'},
    minimal:{font:'rounded',depth:3.3,dx:.9,rim:['#fffbdc','#e2ba64','#956523','#f9dfa1'],face:[[0,'#ffffff'],[.3,'#fffdf1'],[.62,'#faebcd'],[1,'#e6cea3']],edge:['#f2d58f','#be9451','#8e652e'],shade:'#765729',light:'#ffffff',texture:'soft'}
  };
  const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
  function number(n,fallback){return Number.isFinite(Number(n))?Number(n):fallback;}
  function node(tag,attrs={},text){const el=document.createElementNS(NS,tag);for(const [key,value] of Object.entries(attrs))el.setAttribute(key,String(value));if(text!==undefined)el.textContent=String(text);return el;}
  function mix(hex,other,t){const a=hex.slice(1).match(/../g).map(x=>parseInt(x,16));const b=other.slice(1).match(/../g).map(x=>parseInt(x,16));return '#'+a.map((v,i)=>Math.round(v+(b[i]-v)*t).toString(16).padStart(2,'0')).join('');}
  function gradient(defs,id,stops){const g=node('linearGradient',{id,x1:'0%',y1:'0%',x2:'0%',y2:'100%'});for(const [offset,color,alpha] of stops)g.append(node('stop',{offset:offset*100+'%','stop-color':color,...(alpha===undefined?{}:{'stop-opacity':alpha})}));defs.append(g);return `url(#${id})`;}
  function create({label='',skin='cute',fontSize=54,color='',depth=1,gloss=.8,font='auto',boxWidth=242,boxHeight=56}={}){
    skin=Object.prototype.hasOwnProperty.call(themes,skin)?skin:'cute';
    const text=String(label??'');const p=themes[skin];
    const family=Object.prototype.hasOwnProperty.call(fonts,font)?fonts[font]:fonts[p.font];
    const w=Math.max(40,number(boxWidth,242)),h=Math.max(20,number(boxHeight,56));
    const strength=clamp(number(depth,1),0,2),shine=clamp(number(gloss,.8),0,1);
    const requested=clamp(number(fontSize,54),16,80);
    const prefix='gumballz3d-text-'+(++sequence)+'-';
    const svg=node('svg',{xmlns:NS,viewBox:`0 0 ${w} ${h}`,width:'100%',height:'100%',role:'img','aria-label':text,preserveAspectRatio:'xMidYMid meet','data-material':skin});
    if(!text)return svg;
    function metrics(size){if(!measuring)return {width:text.length*size*.65,ascent:size*.9,descent:size*.2};measuring.font=`900 ${size}px ${family}`;const m=measuring.measureText(text);return {width:m.width,ascent:m.actualBoundingBoxAscent||size*.9,descent:m.actualBoundingBoxDescent||size*.18};}
    const raw=metrics(requested),border=requested*.045,rawDepth=p.depth*strength*requested/54;
    const scale=Math.min(1,(w-9)/(raw.width+2*border+p.dx*strength+3),(h-6)/(raw.ascent+raw.descent+2*border+rawDepth+2));
    const size=requested*scale,m=metrics(size),d=p.depth*strength*size/54,dx=p.dx*strength*size/54,rim=Math.max(.65,size*.045);
    const x=(w-dx)/2,y=(h-(m.ascent+m.descent+d))/2+m.ascent;
    const attrs={x,y,'text-anchor':'middle','font-family':family,'font-weight':900,'font-size':size,'stroke-linejoin':'round','paint-order':'stroke fill'};
    const glyph=(more={})=>node('text',{...attrs,...more},text);
    let face=p.face,edge=p.edge,rimColors=p.rim;
    if(/^#[0-9a-f]{6}$/i.test(color)){
      face=[[0,mix(color,'#ffffff',.94)],[.24,mix(color,'#ffffff',.66)],[.48,mix(color,'#ffffff',.32)],[.57,color],[.82,mix(color,'#000000',.19)],[1,mix(color,'#ffffff',.5)]];
      edge=[mix(color,'#ffffff',.2),mix(color,'#000000',.3),mix(color,'#000000',.56)];
      rimColors=[mix(color,'#ffffff',.95),mix(color,'#ffffff',.48),mix(color,'#000000',.4),mix(color,'#ffffff',.7)];
    }
    const defs=node('defs');svg.append(defs);
    const faceFill=gradient(defs,prefix+'face',face);
    const rimFill=gradient(defs,prefix+'rim',rimColors.map((c,i)=>[i/3,c]));
    const sideFill=gradient(defs,prefix+'side',edge.map((c,i)=>[i/2,c]));
    const glossFill=gradient(defs,prefix+'gloss',[[0,'#ffffff',.1*shine],[.16,'#ffffff',.65*shine],[.37,'#ffffff',.14*shine],[.51,'#ffffff',0],[.87,'#ffffff',0],[1,'#ffffff',.22*shine]]);
    const shadow=node('filter',{id:prefix+'shadow',x:'-25%',y:'-35%',width:'150%',height:'190%','color-interpolation-filters':'sRGB'});shadow.append(node('feGaussianBlur',{stdDeviation:Math.max(.4,size*.017)}));defs.append(shadow);
    const bevel=node('filter',{id:prefix+'bevel',x:'-15%',y:'-25%',width:'130%',height:'150%','color-interpolation-filters':'sRGB'});
    bevel.append(node('feGaussianBlur',{in:'SourceAlpha',stdDeviation:Math.max(.35,size*(p.texture==='soft'?.026:.015)),result:'height'}));
    const diffuse=node('feDiffuseLighting',{in:'height',surfaceScale:size*.07,diffuseConstant:1.1,'lighting-color':'#ffffff',result:'diffuse'});
    diffuse.append(node('feDistantLight',{azimuth:225,elevation:55}));bevel.append(diffuse);
    bevel.append(node('feComposite',{in:'diffuse',in2:'SourceAlpha',operator:'in',result:'diffuse-clip'}),node('feBlend',{in:'SourceGraphic',in2:'diffuse-clip',mode:'multiply',result:'shaded'}));
    const specular=node('feSpecularLighting',{in:'height',surfaceScale:size*.10,specularConstant:.5*shine,specularExponent:p.texture==='soft'?18:26,'lighting-color':p.light,result:'specular'});
    specular.append(node('feDistantLight',{azimuth:230,elevation:48}));bevel.append(specular);
    bevel.append(node('feComposite',{in:'specular',in2:'SourceAlpha',operator:'in',result:'specular-clip'}),node('feComposite',{in:'shaded',in2:'specular-clip',operator:'arithmetic',k1:0,k2:1,k3:.8,k4:0}));defs.append(bevel);
    const clip=node('clipPath',{id:prefix+'clip'});clip.append(glyph());defs.append(clip);
    const art=node('g',{'aria-hidden':'true'});svg.append(art);
    art.append(glyph({fill:p.shade,stroke:p.shade,'stroke-width':rim*1.8,opacity:.46,transform:`translate(${dx+.5} ${d+1.2})`,filter:`url(#${prefix}shadow)`}));
    const layers=Math.max(1,Math.ceil(d*2));
    for(let i=layers;i>=0;i--){const t=i/layers;art.append(glyph({fill:sideFill,stroke:sideFill,'stroke-width':rim*2,transform:`translate(${dx*t} ${d*t})`}));}
    art.append(glyph({fill:faceFill,stroke:rimFill,'stroke-width':rim*2,filter:`url(#${prefix}bevel)`}));
    const surface=node('g',{'clip-path':`url(#${prefix}clip)`});art.append(surface);
    surface.append(glyph({fill:'none',stroke:mix(edge[2],'#000000',.12),'stroke-width':Math.max(.5,rim*1.1),transform:`translate(${size*.013} ${size*.018})`,opacity:.66}));
    surface.append(glyph({fill:'none',stroke:p.light,'stroke-width':Math.max(.35,rim*.48),transform:`translate(${-size*.012} ${-size*.017})`,opacity:.64}));
    surface.append(glyph({fill:glossFill}));
    if(p.texture==='metal'){
      for(let i=0;i<6;i++){const px=w*(.13+i*.15);surface.append(node('path',{d:`M${px} ${y-m.ascent}l${size*.44} ${m.ascent+m.descent}`,stroke:'#fffce1','stroke-width':Math.max(.2,size*.004),opacity:.16*shine}));}
    }
    if(p.texture==='crystal'){
      const pattern=node('pattern',{id:prefix+'ice',width:14,height:14,patternUnits:'userSpaceOnUse'});
      pattern.append(node('circle',{cx:3,cy:3,r:.5,fill:'white',opacity:.65*shine}),node('path',{d:'M9 7l3 3-5 2Z',fill:'#4a8dd0',opacity:.16}));defs.append(pattern);
      surface.append(node('rect',{x:0,y:0,width:w,height:h,fill:`url(#${prefix}ice)`}));
    }
    return svg;
  }
  function render(el,options={}){
    const signature=JSON.stringify(options);
    if(cache.get(el)===signature&&el.firstElementChild?.localName==='svg')return el.firstElementChild;
    const svg=create(options);el.replaceChildren(svg);cache.set(el,signature);return svg;
  }
  function serialize(options={}){const svg=create(options);const [, ,w,h]=svg.getAttribute('viewBox').split(' ').map(Number);svg.setAttribute('width',Math.round(w*4));svg.setAttribute('height',Math.round(h*4));return new XMLSerializer().serializeToString(svg);}
  window.GumballZJarText3D=Object.freeze({create,render,serialize,themes:Object.keys(themes)});
})();
