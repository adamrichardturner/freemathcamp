Pod::Spec.new do |s|
  s.name           = 'CrashDiagnostics'
  s.version        = '1.0.0'
  s.summary        = 'Hands the crash and hang diagnostics iOS collects (MetricKit) to the app.'
  s.author         = 'FreeMathCamp'
  s.homepage       = 'https://freemathcamp.app'
  s.license        = 'MIT'
  s.platforms      = { :ios => '15.1' }
  s.source         = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.frameworks     = 'MetricKit'
  s.source_files   = '**/*.swift'
end
