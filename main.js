const vertexShaderSource = `#version 300 es
in vec4 a_position;
void main() {
  gl_Position = a_position;
}
`;

const fragmentShaderSource = `#version 300 es
precision highp float;

uniform vec2 u_resolution;
uniform float u_time;
uniform vec4 u_mouse;
uniform sampler2D u_background;

uniform float u_rainIntensity; 
uniform float u_fogDensity;    
uniform float u_refraction;    
uniform float u_textureMix;    

out vec4 fragColor;

#define S(a, b, t) smoothstep(a, b, t)

vec3 N13(float p) {
   vec3 p3 = fract(vec3(p) * vec3(.1031,.11369,.13787));
   p3 += dot(p3, p3.yzx + 19.19);
   return fract(vec3((p3.x + p3.y)*p3.z, (p3.x+p3.z)*p3.y, (p3.y+p3.z)*p3.x));
}

float N(float t) {
    return fract(sin(t*12345.564)*7658.76);
}

float Saw(float b, float t) {
	return S(0., b, t)*S(1., b, t);
}

vec2 DropLayer2(vec2 uv, float t) {
    vec2 UV = uv;
    uv.y += t*0.75;
    vec2 a = vec2(6., 1.);
    vec2 grid = a*2.;
    vec2 id = floor(uv*grid);
    
    float colShift = N(id.x); 
    uv.y += colShift;
    
    id = floor(uv*grid);
    vec3 n = N13(id.x*35.2+id.y*2376.1);
    vec2 st = fract(uv*grid)-vec2(.5, 0);
    
    float x = n.x-.5;
    float y = UV.y*20.;
    float wiggle = sin(y+sin(y));
    x += wiggle*(.5-abs(x))*(n.z-.5);
    x *= .7;
    float ti = fract(t+n.z);
    y = (Saw(.85, ti)-.5)*.9+.5;
    vec2 p = vec2(x, y);
    
    float d = length((st-p)*a.yx);
    float mainDrop = S(.4, .0, d);
    
    float r = sqrt(S(1., y, st.y));
    float cd = abs(st.x-x);
    float trail = S(.23*r, .15*r*r, cd);
    float trailFront = S(-.02, .02, st.y-y);
    trail *= trailFront*r*r;
    
    y = UV.y;
    float trail2 = S(.2*r, .0, cd);
    float droplets = max(0., (sin(y*(1.-y)*120.)-st.y))*trail2*trailFront*n.z;
    y = fract(y*10.)+(st.y-.5);
    float dd = length(st-vec2(x, y));
    droplets = S(.3, 0., dd);
    float m = mainDrop+droplets*r*trailFront;
    
    return vec2(m, trail);
}

float StaticDrops(vec2 uv, float t) {
	uv *= 40.;
    vec2 id = floor(uv);
    uv = fract(uv)-.5;
    vec3 n = N13(id.x*107.45+id.y*3543.654);
    vec2 p = (n.xy-.5)*.7;
    float d = length(uv-p);
    
    float fade = Saw(.025, fract(t+n.z));
    float c = S(.3, 0., d)*fract(n.z*10.)*fade;
    return c;
}

vec2 Drops(vec2 uv, float t, float l0, float l1, float l2) {
    float s = StaticDrops(uv, t)*l0; 
    vec2 m1 = DropLayer2(uv, t)*l1;
    vec2 m2 = DropLayer2(uv*1.85, t)*l2;
    
    float c = s+m1.x+m2.x;
    c = S(.3, 1., c);
    
    return vec2(c, max(m1.y*l0, m2.y*l1));
}

vec3 InternalFluidBackground(vec2 uv, float blur) {
    float t = u_time * 0.1;
    vec2 p = uv * 3.0;
    
    for(int i=1; i<4; i++){
        float fi = float(i);
        p.x += 0.4/fi * sin(fi * p.y + t + fi);
        p.y += 0.4/fi * cos(fi * p.x + t + fi);
    }
    
    vec3 colorA = vec3(0.05, 0.1, 0.2); 
    vec3 colorB = vec3(0.15, 0.05, 0.2); 
    
    float pattern = sin(p.x + p.y) * 0.5 + 0.5;
    vec3 col = mix(colorA, colorB, pattern);
    
    return mix(col, vec3(0.1, 0.12, 0.15), blur * 0.1);
}

void main() {
    vec2 fragCoord = gl_FragCoord.xy;
    vec2 uv = (fragCoord.xy - 0.5 * u_resolution.xy) / u_resolution.y;
    vec2 UV = fragCoord.xy / u_resolution.xy;
    
    float T = u_time;
    float zoom = -cos(T * 0.2);
    uv *= 0.7 + zoom * 0.15;
    
    float rainAmount = u_rainIntensity;
    float t = T * 0.2;
    
    float maxBlur = mix(3.0, 7.0, rainAmount) * u_fogDensity;
    float minBlur = 1.0 * u_fogDensity;
    
    float staticDrops = S(-0.5, 1.0, rainAmount) * 2.0;
    float layer1 = S(0.25, 0.75, rainAmount);
    float layer2 = S(0.0, 0.5, rainAmount);
    
    vec2 c = Drops(uv, t, staticDrops, layer1, layer2);
    
    vec2 e = vec2(0.001, 0.);
    float cx = Drops(uv + e, t, staticDrops, layer1, layer2).x;
    float cy = Drops(uv + e.yx, t, staticDrops, layer1, layer2).x;
    vec2 n = vec2(cx - c.x, cy - c.x);
    
    n *= u_refraction;
    
    float focus = mix(maxBlur - c.y, minBlur, S(0.1, 0.2, c.x));
    
    vec3 texCol = textureLod(u_background, UV + n, focus).rgb;
    vec3 bgCol = InternalFluidBackground(UV + n, focus);
    
    vec3 col = mix(bgCol, texCol, u_textureMix);
    
    float lt = (T + 3.0) * 0.5;
    float lightning = sin(lt * sin(lt * 10.0));
    lightning *= pow(max(0.0, sin(lt + sin(lt))), 10.0);
    col *= 1.0 + lightning * 0.5 * rainAmount;
    col *= 1.0 - dot(UV - 0.5, UV - 0.5);
    
    fragColor = vec4(col, 1.0);
}
`;

function createShader(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.error(gl.getShaderInfoLog(shader));
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function createProgram(gl, vs, fs) {
  const program = gl.createProgram();
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.error(gl.getProgramInfoLog(program));
    return null;
  }
  return program;
}

const canvas = document.getElementById('canvas');
const gl = canvas.getContext('webgl2');

if (!gl) {
  alert('WebGL 2.0 not supported');
}

const vs = createShader(gl, gl.VERTEX_SHADER, vertexShaderSource);
const fs = createShader(gl, gl.FRAGMENT_SHADER, fragmentShaderSource);
const program = createProgram(gl, vs, fs);

const positionAttributeLocation = gl.getAttribLocation(program, 'a_position');
const resolutionLocation = gl.getUniformLocation(program, 'u_resolution');
const timeLocation = gl.getUniformLocation(program, 'u_time');
const mouseLocation = gl.getUniformLocation(program, 'u_mouse');
const backgroundLocation = gl.getUniformLocation(program, 'u_background');
const rainIntensityLocation = gl.getUniformLocation(program, 'u_rainIntensity');
const fogDensityLocation = gl.getUniformLocation(program, 'u_fogDensity');
const refractionLocation = gl.getUniformLocation(program, 'u_refraction');
const textureMixLocation = gl.getUniformLocation(program, 'u_textureMix');

const positionBuffer = gl.createBuffer();
gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
  -1, -1,
   1, -1,
  -1,  1,
  -1,  1,
   1, -1,
   1,  1,
]), gl.STATIC_DRAW);

const vao = gl.createVertexArray();
gl.bindVertexArray(vao);
gl.enableVertexAttribArray(positionAttributeLocation);
gl.vertexAttribPointer(positionAttributeLocation, 2, gl.FLOAT, false, 0, 0);

const texture = gl.createTexture();
gl.bindTexture(gl.TEXTURE_2D, texture);
gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));

const image = new Image();
image.src = 'background.png';
image.onload = () => {
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
  gl.generateMipmap(gl.TEXTURE_2D);
};

let mouseX = 0, mouseY = 0, mouseZ = 0, mouseW = 0;
window.addEventListener('mousemove', e => {
  mouseX = e.clientX;
  mouseY = canvas.height - e.clientY;
});
window.addEventListener('mousedown', () => mouseZ = 1);
window.addEventListener('mouseup', () => mouseZ = 0);

// UI Controls
const controls = {
    rain: document.getElementById('rainIntensity'),
    fog: document.getElementById('fogDensity'),
    refraction: document.getElementById('refractionStrength'),
    mix: document.getElementById('textureMix')
};

const labels = {
    rain: document.getElementById('val-rain'),
    fog: document.getElementById('val-fog'),
    refraction: document.getElementById('val-refraction'),
    mix: document.getElementById('val-mix')
};

function render(time) {
  time *= 0.001; // convert to seconds

  if (canvas.width !== canvas.clientWidth || canvas.height !== canvas.clientHeight) {
    canvas.width = canvas.clientWidth;
    canvas.height = canvas.clientHeight;
    gl.viewport(0, 0, canvas.width, canvas.height);
  }

  gl.clearColor(0, 0, 0, 1);
  gl.clear(gl.COLOR_BUFFER_BIT);

  gl.useProgram(program);
  gl.bindVertexArray(vao);

  gl.uniform2f(resolutionLocation, canvas.width, canvas.height);
  gl.uniform1f(timeLocation, time);
  gl.uniform4f(mouseLocation, mouseX, mouseY, mouseZ, mouseW);
  
  gl.uniform1f(rainIntensityLocation, parseFloat(controls.rain.value));
  gl.uniform1f(fogDensityLocation, parseFloat(controls.fog.value));
  gl.uniform1f(refractionLocation, parseFloat(controls.refraction.value));
  gl.uniform1f(textureMixLocation, parseFloat(controls.mix.value));

  // Update UI labels
  labels.rain.innerText = controls.rain.value;
  labels.fog.innerText = controls.fog.value;
  labels.refraction.innerText = controls.refraction.value;
  labels.mix.innerText = controls.mix.value;

  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.uniform1i(backgroundLocation, 0);

  gl.drawArrays(gl.TRIANGLES, 0, 6);

  requestAnimationFrame(render);
}

requestAnimationFrame(render);
