import './ui/styles.css';

const params = new URLSearchParams(location.search);
if (params.has('bench') || params.has('view')) document.getElementById('root')!.style.display = 'none';
if (params.has('bench')) {
  const c = document.createElement('canvas');
  c.style.cssText = 'width:100vw;height:100vh;display:block';
  document.body.appendChild(c);
  import('./bench').then((m) => m.runBench(c));
} else if (params.has('view')) {
  const c = document.createElement('canvas');
  c.style.cssText = 'width:100vw;height:100vh;display:block';
  document.body.appendChild(c);
  import('./viewtest').then((m) => m.runViewTest(c, params));
} else {
  import('./ui/App').then((m) => m.mount(document.getElementById('root')!));
}
