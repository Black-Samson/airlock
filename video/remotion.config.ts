import { Config } from '@remotion/cli/config'

Config.setEntryPoint('src/index.ts')
Config.setVideoImageFormat('jpeg')
Config.setJpegQuality(100)
Config.setCodec('h264')
Config.setCrf(17)
Config.setX264Preset('slow')
Config.setPixelFormat('yuv420p')
Config.setAudioBitrate('192k')
Config.setConcurrency(3)
Config.setDelayRenderTimeoutInMilliseconds(120000)
