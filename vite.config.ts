import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

export default defineConfig({
  plugins: [viteSingleFile()],
  build: {
    // 强制将所有资产（无论多大）都内联为 Base64
    // 这样图片就不会作为独立文件输出了
    assetsInlineLimit: 100000000, // 约 100MB，确保你的 PNG 被包含
  },
});