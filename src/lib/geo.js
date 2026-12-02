/** 设备定位封装（HTTPS/localhost 下可用；失败时返回明确错误，由用户手动录入） */
export function getCurrentPosition(timeoutMs = 12000) {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(new Error('当前设备/浏览器不支持定位，请手动输入经纬度'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
          accuracy: Math.round(pos.coords.accuracy),
          source: 'device',
        });
      },
      (err) => {
        const map = {
          1: '定位权限被拒绝，可在浏览器/系统设置中允许定位，或手动输入',
          2: '位置不可用（室内/无卫星信号），请到开阔处重试或手动输入',
          3: '定位超时，请到开阔处重试或手动输入',
        };
        reject(new Error(map[err.code] || `定位失败（${err.code}）`));
      },
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 30000 },
    );
  });
}
