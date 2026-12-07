# Only patches the generated simulator wrapper in the isolated CI checkout.
require 'xcodeproj'
require 'fileutils'
require 'json'
cfg=JSON.parse(File.read('capacitor.config.json'))
abort 'Preview identity required' unless cfg['appId']=='com.smss.examportal.iemispreview'
project=Xcodeproj::Project.open('ios/App/App.xcodeproj')
target=project.targets.find { |t| t.name=='App' } or abort 'App target missing'
group=project.main_group['App'] or abort 'App group missing'
%w[ConnectorBrowser.swift SmssIemisBrowserPlugin.swift SmssBridgeViewController.swift].each do |name|
  FileUtils.cp("../mobile-iemis-connector/ios/#{name}", "ios/App/App/#{name}")
  ref=group.files.find { |f| f.path==name } || group.new_file(name)
  target.add_file_references([ref]) unless target.source_build_phase.files_references.include?(ref)
end
asset='smss-iemis-reader.js'
abort 'Pinned reader generation failed' unless system('node','../mobile-iemis-connector/emit-reader.mjs',"ios/App/App/#{asset}")
ref=group.files.find { |f| f.path==asset } || group.new_file(asset)
target.resources_build_phase.add_file_reference(ref) unless target.resources_build_phase.files_references.include?(ref)
observer='smss-iemis-observer.js'
abort 'Pinned observer generation failed' unless system('node','../mobile-iemis-connector/emit-reader.mjs',"ios/App/App/#{observer}",'observer')
observer_ref=group.files.find { |f| f.path==observer } || group.new_file(observer)
target.resources_build_phase.add_file_reference(observer_ref) unless target.resources_build_phase.files_references.include?(observer_ref)
story='ios/App/App/Base.lproj/Main.storyboard'
xml=File.read(story)
abort 'Expected Capacitor bridge storyboard' unless xml.include?('customClass="CAPBridgeViewController"')
xml=xml.sub('customClass="CAPBridgeViewController"','customClass="SmssBridgeViewController"')
xml=xml.sub(/customClass="SmssBridgeViewController"[^>]*customModule="Capacitor"/) { |s| s.sub('customModule="Capacitor"','customModule="App" customModuleProvider="target"') }
File.write(story,xml)
project.save
puts 'SMSS iOS preview plugin registered'
