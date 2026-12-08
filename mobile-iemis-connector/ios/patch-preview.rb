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

# A separate logic-test bundle includes the same reader source and assets.
# It does not launch the Capacitor app or access the live portal.
test_group=project.main_group.new_group('IemisRuntimeTests','IemisRuntimeTests')
FileUtils.mkdir_p('ios/App/IemisRuntimeTests')
FileUtils.cp('../mobile-iemis-connector/ios/tests/IemisRuntimeTests.swift','ios/App/IemisRuntimeTests/IemisRuntimeTests.swift')
test_target=project.new_target(:unit_test_bundle,'IemisRuntimeTests',:ios,'15.0')
test_target.add_file_references([test_group.new_file('IemisRuntimeTests.swift'),group.files.find { |f| f.path=='ConnectorBrowser.swift' }])
[ref,observer_ref].each { |file| test_target.resources_build_phase.add_file_reference(file) }
test_target.build_configurations.each do |config|
  config.build_settings['PRODUCT_BUNDLE_IDENTIFIER']='com.smss.examportal.iemispreview.runtimeTests'
  config.build_settings['PRODUCT_NAME']='IemisRuntimeTests'
  config.build_settings['EXECUTABLE_NAME']='IemisRuntimeTests'
  config.build_settings['GENERATE_INFOPLIST_FILE']='YES'
  config.build_settings['SWIFT_VERSION']='5.0'
  config.build_settings['CODE_SIGNING_ALLOWED']='NO'
  config.build_settings['TARGETED_DEVICE_FAMILY']='1,2'
end
project.save
scheme=Xcodeproj::XCScheme.new
scheme.add_build_target(test_target)
scheme.add_test_target(test_target)
scheme.save_as(project.path,'SMSSIEMISRuntime',true)
puts 'Offline iOS runtime test scheme registered'
