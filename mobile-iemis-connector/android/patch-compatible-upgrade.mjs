// Controlled same-package test candidate; normal launcher retains production home.
// Only an explicit launcher shortcut and native confirmation may open QA.
// Never distribute this build as the public update before physical acceptance.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
const root=process.cwd(),phase=process.argv[2];
const preview='https://exam-portal-smss-95016--iemis-direct-v46-kxkg2wbo.web.app/';
const production='https://exam-portal-smss-95016.web.app/';
const host=new URL(preview).hostname;
if(process.env.SMSS_COMPATIBLE_UPGRADE_QA!=='1')throw Error('Controlled candidate opt-in required');
const cfgPath=resolve(root,'capacitor.config.json');
const cfg=JSON.parse(readFileSync(cfgPath,'utf8'));
if(cfg.appId!=='com.smss.examportal'||cfg.appName!=='SMSS Exam Portal'||cfg.server?.url!==production||cfg.server.cleartext!==false)throw Error('Original production identity and home required');
if(phase==='configure'){
 if((cfg.server.allowNavigation||[]).some(h=>h!==host))throw Error('Unexpected navigation allowlist');
 cfg.server.allowNavigation=[host];
 writeFileSync(cfgPath,JSON.stringify(cfg,null,2)+'\n');
}else if(phase==='patch'){
 if(JSON.stringify(cfg.server.allowNavigation)!==JSON.stringify([host]))throw Error('QA navigation not explicitly configured');
 const base=resolve(root,'android/app/src/main');
 const main=resolve(base,'java/com/smss/examportal/MainActivity.java');
 let java=readFileSync(main,'utf8');
 const anchor='    super.onCreate(savedInstanceState);';
 if(!java.includes('SMSS_RELAUNCH_RECOVERY')||!java.includes('registerPlugin(np.smss.iemis.mobile.SmssIemisBrowserPlugin.class)')||java.split(anchor).length!==2||java.includes('SMSS_EXPLICIT_QA_SHORTCUT'))throw Error('Unexpected wrapper patch state');
 java=java.replace(anchor,anchor+'\n    handleSmssShortcut(getIntent());');
 const methodAnchor='  // SMSS_RELAUNCH_RECOVERY:';
 if(java.split(methodAnchor).length!==2)throw Error('Unexpected activity structure');
 java=java.replace(methodAnchor,`  // SMSS_EXPLICIT_QA_SHORTCUT — no change to normal launcher origin.
  @Override protected void onNewIntent(android.content.Intent intent) {
    super.onNewIntent(intent);
    setIntent(intent);
    handleSmssShortcut(intent);
  }
  private void handleSmssShortcut(android.content.Intent intent) {
    if (intent == null) return;
    String action = intent.getAction();
    if ("com.smss.examportal.RETURN_HOME".equals(action)) {
      if (getBridge() != null) getBridge().getWebView().loadUrl("${production}");
    } else if ("com.smss.examportal.OPEN_IEMIS_QA".equals(action)) {
      new android.app.AlertDialog.Builder(this)
        .setTitle("IEMIS परीक्षण")
        .setMessage("यो QA Preview हो। आधिकारिक डाटा Save/Publish नगर्नुहोस्। सामान्य App खोल्न Return to SMSS Home प्रयोग गर्नुहोस्।")
        .setNegativeButton("Cancel", null)
        .setPositiveButton("Open QA", (dialog, which) -> {
          if (!isFinishing() && !isDestroyed() && getBridge() != null)
            getBridge().getWebView().loadUrl("${preview}");
        }).show();
    }
  }
`+methodAnchor);
 writeFileSync(main,java);
 const res=resolve(base,'res/xml');mkdirSync(res,{recursive:true});
 writeFileSync(resolve(res,'smss_qa_shortcuts.xml'),`<?xml version="1.0" encoding="utf-8"?>
<shortcuts xmlns:android="http://schemas.android.com/apk/res/android">
  <shortcut android:shortcutId="smss_iemis_qa" android:enabled="true" android:icon="@mipmap/ic_launcher" android:shortcutShortLabel="IEMIS QA">
    <intent android:action="com.smss.examportal.OPEN_IEMIS_QA" android:targetPackage="com.smss.examportal" android:targetClass="com.smss.examportal.MainActivity"/>
  </shortcut>
  <shortcut android:shortcutId="smss_return_home" android:enabled="true" android:icon="@mipmap/ic_launcher" android:shortcutShortLabel="SMSS Home">
    <intent android:action="com.smss.examportal.RETURN_HOME" android:targetPackage="com.smss.examportal" android:targetClass="com.smss.examportal.MainActivity"/>
  </shortcut>
</shortcuts>
`);
 // Android requires shortcut labels to be string resources.
 const values=resolve(base,'res/values');mkdirSync(values,{recursive:true});
 writeFileSync(resolve(values,'smss_qa_shortcut_strings.xml'),'<resources><string name="smss_iemis_qa_label">IEMIS QA</string><string name="smss_home_label">SMSS Home</string></resources>\n');
 const shortcut=resolve(res,'smss_qa_shortcuts.xml');
 writeFileSync(shortcut,readFileSync(shortcut,'utf8').replace('android:shortcutShortLabel="IEMIS QA"','android:shortcutShortLabel="@string/smss_iemis_qa_label"').replace('android:shortcutShortLabel="SMSS Home"','android:shortcutShortLabel="@string/smss_home_label"'));
 const manifest=resolve(base,'AndroidManifest.xml');
 let xml=readFileSync(manifest,'utf8');
 const launcher=/<activity\b[^>]*android:name="(?:\.MainActivity|com\.smss\.examportal\.MainActivity)"[^>]*>/;
 if(!launcher.test(xml)||xml.includes('android.app.shortcuts'))throw Error('Unexpected launcher declaration');
 xml=xml.replace(launcher,match=>match+'\n            <meta-data android:name="android.app.shortcuts" android:resource="@xml/smss_qa_shortcuts" />');
 writeFileSync(manifest,xml);
 console.log('Same-package candidate: production default, explicit QA shortcut, exact preview allowlist.');
}else throw Error('Expected configure or patch');
