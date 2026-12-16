Pod::Spec.new do |s|
  s.name           = 'DiaryWidgetsBridge'
  s.version        = '1.0.0'
  s.summary        = 'Shares the diary snapshot with the Diary App widgets.'
  s.description    = 'Writes the widget snapshot and photos to the App Group and reloads the widgets.'
  s.author         = 'KoiFlame Studios LLC'
  s.homepage       = 'https://github.com/CarlsonMichael6453/diary-app'
  s.platforms      = { :ios => '15.1' }
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  s.source_files = '**/*.{h,m,mm,swift}'
end
