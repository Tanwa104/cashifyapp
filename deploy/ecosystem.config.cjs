module.exports = {
  apps: [
    {
      name: 'vadodara-buyback-api',
      cwd: './api',
      script: 'dist/server.js',
      instances: 1,
      exec_mode: 'fork',
      env_production: {
        NODE_ENV: 'production',
        PORT: 4000
      }
    }
  ]
};
