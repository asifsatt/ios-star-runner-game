# Regenerates StarLighter.xcodeproj. Only needed if you add files outside Xcode: gem install xcodeproj && ruby make_project.rb
require 'xcodeproj'
Dir.chdir(__dir__)
p = Xcodeproj::Project.new('StarLighter.xcodeproj')
t = p.new_target(:application, 'StarLighter', :ios, '16.4', nil, :swift)
g = p.main_group.new_group('StarLighter', 'StarLighter')
t.add_file_references(%w[StarLighterApp.swift GameController.swift].map { |f| g.new_file(f) })
t.add_resources(%w[game.html Assets.xcassets].map { |f| g.new_file(f) })
t.build_configurations.each do |c|
  c.build_settings.merge!(
    'PRODUCT_BUNDLE_IDENTIFIER' => 'com.example.starlighter', 'PRODUCT_NAME' => '$(TARGET_NAME)', 'SWIFT_VERSION' => '5.0',
    'MARKETING_VERSION' => '1.0', 'CURRENT_PROJECT_VERSION' => '1', 'GENERATE_INFOPLIST_FILE' => 'YES', 'CODE_SIGN_STYLE' => 'Automatic',
    'TARGETED_DEVICE_FAMILY' => '1,2', 'ASSETCATALOG_COMPILER_APPICON_NAME' => 'AppIcon', 'ASSETCATALOG_COMPILER_GLOBAL_ACCENT_COLOR_NAME' => '',
    'INFOPLIST_KEY_CFBundleDisplayName' => 'Star Lighter', 'INFOPLIST_KEY_LSApplicationCategoryType' => 'public.app-category.games',
    'INFOPLIST_KEY_UILaunchScreen_Generation' => 'YES', 'INFOPLIST_KEY_UIApplicationSceneManifest_Generation' => 'YES', 'INFOPLIST_KEY_UIStatusBarHidden' => 'YES', 'INFOPLIST_KEY_UIRequiresFullScreen' => 'YES',
    'INFOPLIST_KEY_ITSAppUsesNonExemptEncryption' => 'NO',
    'INFOPLIST_KEY_UISupportedInterfaceOrientations' => 'UIInterfaceOrientationLandscapeLeft UIInterfaceOrientationLandscapeRight UIInterfaceOrientationPortrait',
    'INFOPLIST_KEY_UISupportedInterfaceOrientations_iPad' => 'UIInterfaceOrientationLandscapeLeft UIInterfaceOrientationLandscapeRight UIInterfaceOrientationPortrait UIInterfaceOrientationPortraitUpsideDown',
    'LD_RUNPATH_SEARCH_PATHS' => ['$(inherited)', '@executable_path/Frameworks'])
end
p.save
s = Xcodeproj::XCScheme.new; s.configure_with_targets(t, nil, launch_target: t); s.save_as('StarLighter.xcodeproj', 'StarLighter', true)
