// No authentication, academic data, external network or storage writes.
document.getElementById('refresh').addEventListener('click',()=>location.reload());
if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js',{scope:'/'}).then(r=>r.update()).catch(()=>{});
