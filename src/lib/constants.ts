/** Minimum color temperature */
export const MIN_CT = 2_000;
/** Maximum color temperature */
export const MAX_CT = 6_500;
/** Minimum color temperature of group objects (555 mired), groups with third party lights can report lower values than lights */
export const GROUP_CT_MIN = 1_802;
/** Maximum color temperature of group objects (150 mired), the bridge reports e.g. 152 mired for groups */
export const GROUP_CT_MAX = 6_667;

/** Sensor types (`type` of API v1), for which a channel is created. The software sensors are added if configured */
export const SUPPORTED_SENSORS = [
    'ZLLSwitch',
    'ZGPSwitch',
    'Daylight',
    'ZLLTemperature',
    'ZLLPresence',
    'ZLLLightLevel',
    'ZLLRelativeRotary',
];
/** Sensors, which only exist in the bridge, e.g. created by rules */
export const SOFTWARE_SENSORS = ['CLIPGenericStatus', 'CLIPGenericFlag'];
