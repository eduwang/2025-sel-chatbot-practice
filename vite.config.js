// vite.config.js
import { defineConfig } from 'vite';
import { resolve } from 'path';

export default defineConfig({
  base: '/',
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        student: resolve(__dirname, 'student.html'),
        teacherMonitor: resolve(__dirname, 'teacherMonitor.html'),
      },
      output: {
        entryFileNames: 'assets/[name].[hash].js',
        chunkFileNames: 'assets/[name].[hash].js',
        assetFileNames: 'assets/[name].[hash].[ext]',
      },
    },
    // 빌드 최적화
    minify: 'esbuild',
    sourcemap: false,
    // 청크 크기 경고 제한 증가
    chunkSizeWarningLimit: 1000,
  },
  // 개발 서버 설정
  server: {
    port: 3000,
    open: true,
  },
  // 환경변수 접두사
  envPrefix: 'VITE_',
});
