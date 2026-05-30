import { estimatePosition } from '../../../modules/wifi-imu-navigation/src/index.js';

/**
 * Express adapter example.
 * Usage in gateway:
 *   import { registerWifiImuNavigationRoute } from './routes/wifiImuNavigationRoute.js';
 *   registerWifiImuNavigationRoute(app);
 */
export function registerWifiImuNavigationRoute(app) {
  app.post('/api/modules/wifi-imu-navigation/estimate', (req, res) => {
    try {
      const result = estimatePosition(req.body);
      res.json(result);
    } catch (error) {
      res.status(400).json({
        error: 'WIFI_IMU_ESTIMATION_FAILED',
        message: error.message
      });
    }
  });
}
