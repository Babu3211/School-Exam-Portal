document.getElementById('refresh').addEventListener('click',()=>location.reload());
if('serviceWorker' in navigator)navigator.serviceWorker.register('/School-Exam-Portal/sw.js',{scope:'/School-Exam-Portal/'}).then(r=>r.update()).catch(()=>{});
