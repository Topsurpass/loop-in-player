Pod::Spec.new do |s|
  s.name           = 'LoopWaveRemoteCommands'
  s.version        = '1.0.0'
  s.summary        = 'Lock screen next and previous track commands for LoopWave.'
  s.description    = 'Adds nextTrackCommand and previousTrackCommand handlers to the shared MPRemoteCommandCenter and forwards them to JS.'
  s.author         = 'LoopWave'
  s.homepage       = 'https://github.com/loopwave/loopwave'
  s.platforms      = {
    :ios => '16.4'
  }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.source_files = "**/*.{h,m,mm,swift}"
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }
end
