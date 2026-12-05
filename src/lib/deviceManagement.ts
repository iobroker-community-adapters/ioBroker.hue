import {
    ACTIONS,
    DeviceManagement,
    type ControlState,
    type DeviceAction,
    type DeviceControl,
    type DeviceDetails,
    type DeviceInfo,
    type DeviceLoadContext,
    type DeviceStatus,
    type InstanceDetails,
} from '@iobroker/dm-utils';
import { MAX_CT, MIN_CT, SOFTWARE_SENSORS, SUPPORTED_SENSORS } from './constants';
import { getName } from './tools';

/**
 * Lights, groups and sensors of the Hue bridge in the device manager.
 *
 * The objects stay the source: a card shows the states of a channel and writes into them, like a user would do.
 * The adapter then sends the change to the bridge (`onStateChange`), so there is only one way to control a light.
 */

type Kind = 'light' | 'group' | 'sensor' | 'contact';

interface HueDevice {
    /** Full ID of the channel (light, group, sensor) or of the device (contact sensor of API v2) */
    id: string;
    kind: Kind;
    obj: ioBroker.ChannelObject | ioBroker.DeviceObject;
    /** The states directly below the device, by the last part of their ID */
    states: Map<string, ioBroker.StateObject>;
}

/** Roles of the light channels: see `light.type` in main.ts */
const LIGHT_ROLES = ['light.color', 'light.dimmer', 'switch'];

/** Order of the groups in the list */
const KIND_ORDER: Record<Kind, number> = { light: 0, group: 1, sensor: 2, contact: 2 };

const CONNECTION = { true: 'connected', false: 'disconnected' } as const;

/** Material icons as SVG: the admin draws them inline and colors them like the text */
function toDataUrl(path: string): string {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor"><path d="${path}"/></svg>`;
    return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
}

const ICONS = {
    light: toDataUrl(
        'M9 21c0 .5.4 1 1 1h4c.6 0 1-.5 1-1v-1H9zm3-19C8.1 2 5 5.1 5 9c0 2.4 1.2 4.5 3 5.7V17c0 .5.4 1 1 1h6c.6 0 1-.5 1-1v-2.3c1.8-1.3 3-3.4 3-5.7 0-3.9-3.1-7-7-7',
    ),
    plug: toDataUrl(
        'M16.01 7 16 3h-2v4h-4V3H8v4h-.01C7 6.99 6 7.99 6 8.99v5.49L9.5 18v3h5v-3l3.5-3.51v-5.5c0-1-1-2-1.99-1.99',
    ),
    room: toDataUrl('M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z'),
    zone: toDataUrl('m11.99 18.54-7.37-5.73L3 14.07l9 7 9-7-1.63-1.27zM12 16l7.36-5.73L21 9l-9-7-9 7 1.63 1.27z'),
    motion: toDataUrl(
        'M7.76 16.24C6.67 15.16 6 13.66 6 12s.67-3.16 1.76-4.24l1.42 1.42C8.45 9.9 8 10.9 8 12s.45 2.1 1.17 2.83zm8.48 0C17.33 15.16 18 13.66 18 12s-.67-3.16-1.76-4.24l-1.42 1.42C15.55 9.9 16 10.9 16 12s-.45 2.1-1.17 2.83zM12 10c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2m8 2c0 2.21-.9 4.21-2.35 5.65l1.42 1.42C20.88 17.26 22 14.76 22 12s-1.12-5.26-2.93-7.07l-1.42 1.42C19.1 7.79 20 9.79 20 12M6.35 6.35 4.93 4.93C3.12 6.74 2 9.24 2 12s1.12 5.26 2.93 7.07l1.42-1.42C4.9 16.21 4 14.21 4 12s.9-4.21 2.35-5.65',
    ),
    temperature: toDataUrl(
        'M15 13V5c0-1.66-1.34-3-3-3S9 3.34 9 5v8c-1.21.91-2 2.37-2 4 0 2.76 2.24 5 5 5s5-2.24 5-5c0-1.63-.79-3.09-2-4m-4-2V5c0-.55.45-1 1-1s1 .45 1 1v1h-1v1h1v2h-1v1h1v1z',
    ),
    sun: toDataUrl(
        'm6.76 4.84-1.8-1.79-1.41 1.41 1.79 1.79zM4 10.5H1v2h3zm9-9.95h-2V3.5h2zm7.45 3.91-1.41-1.41-1.79 1.79 1.41 1.41zm-3.21 13.7 1.79 1.8 1.41-1.41-1.8-1.79zM20 10.5v2h3v-2zm-8-5c-3.31 0-6 2.69-6 6s2.69 6 6 6 6-2.69 6-6-2.69-6-6-6m-1 16.95h2V19.5h-2zm-7.45-3.91 1.41 1.41 1.79-1.8-1.41-1.41z',
    ),
    remote: toDataUrl(
        'M15 9H9c-.55 0-1 .45-1 1v12c0 .55.45 1 1 1h6c.55 0 1-.45 1-1V10c0-.55-.45-1-1-1m-3 6c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2M7.05 6.05l1.41 1.41C9.37 6.56 10.62 6 12 6s2.63.56 3.54 1.46l1.41-1.41C15.68 4.78 13.93 4 12 4s-3.68.78-4.95 2.05M12 0C8.96 0 6.21 1.23 4.22 3.22l1.41 1.41C7.26 3.01 9.51 2 12 2s4.74 1.01 6.36 2.64l1.41-1.41C17.79 1.23 15.04 0 12 0',
    ),
    door: toDataUrl(
        'M18 2H6c-1.1 0-2 .9-2 2v18h16V4c0-1.1-.9-2-2-2m-2.5 11.5c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5',
    ),
    software: toDataUrl(
        'M3 17v2h6v-2zM3 5v2h10V5zm10 16v-2h8v-2h-8v-2h-2v6zM7 9v2H3v2h4v2h2V9zm14 4v-2H11v2zm-6-4h2V7h4V5h-4V3h-2z',
    ),
};

/** Icon of a sensor card by the sensor type of API v1 */
const SENSOR_ICONS: Record<string, string> = {
    ZLLPresence: ICONS.motion,
    ZLLTemperature: ICONS.temperature,
    ZLLLightLevel: ICONS.sun,
    Daylight: ICONS.sun,
    ZLLSwitch: ICONS.remote,
    ZGPSwitch: ICONS.remote,
    ZLLRelativeRotary: ICONS.remote,
};

const T = {
    lights: {
        en: 'Lights',
        de: 'Lampen',
        ru: 'Лампы',
        pt: 'Luzes',
        nl: 'Lampen',
        fr: 'Lampes',
        it: 'Luci',
        es: 'Luces',
        pl: 'Lampy',
        uk: 'Лампи',
        'zh-cn': '灯',
    },
    groups: {
        en: 'Rooms and zones',
        de: 'Räume und Zonen',
        ru: 'Комнаты и зоны',
        pt: 'Divisões e zonas',
        nl: 'Ruimtes en zones',
        fr: 'Pièces et zones',
        it: 'Stanze e zone',
        es: 'Habitaciones y zonas',
        pl: 'Pokoje i strefy',
        uk: 'Кімнати та зони',
        'zh-cn': '房间和区域',
    },
    sensors: {
        en: 'Sensors',
        de: 'Sensoren',
        ru: 'Датчики',
        pt: 'Sensores',
        nl: 'Sensoren',
        fr: 'Capteurs',
        it: 'Sensori',
        es: 'Sensores',
        pl: 'Czujniki',
        uk: 'Датчики',
        'zh-cn': '传感器',
    },
    brightness: {
        en: 'Brightness',
        de: 'Helligkeit',
        ru: 'Яркость',
        pt: 'Brilho',
        nl: 'Helderheid',
        fr: 'Luminosité',
        it: 'Luminosità',
        es: 'Brillo',
        pl: 'Jasność',
        uk: 'Яскравість',
        'zh-cn': '亮度',
    },
    colorTemperature: {
        en: 'Color temperature',
        de: 'Farbtemperatur',
        ru: 'Цветовая температура',
        pt: 'Temperatura de cor',
        nl: 'Kleurtemperatuur',
        fr: 'Température de couleur',
        it: 'Temperatura colore',
        es: 'Temperatura de color',
        pl: 'Temperatura barwowa',
        uk: 'Колірна температура',
        'zh-cn': '色温',
    },
    identify: {
        en: 'Identify (blinks once)',
        de: 'Identifizieren (blinkt einmal)',
        ru: 'Определить (мигнёт один раз)',
        pt: 'Identificar (pisca uma vez)',
        nl: 'Identificeren (knippert één keer)',
        fr: 'Identifier (clignote une fois)',
        it: 'Identifica (lampeggia una volta)',
        es: 'Identificar (parpadea una vez)',
        pl: 'Identyfikuj (mignie raz)',
        uk: 'Ідентифікувати (блимне один раз)',
        'zh-cn': '识别（闪烁一次）',
    },
    enable: {
        en: 'Switch sensor on or off',
        de: 'Sensor ein- oder ausschalten',
        ru: 'Включить или выключить датчик',
        pt: 'Ligar ou desligar o sensor',
        nl: 'Sensor in- of uitschakelen',
        fr: 'Activer ou désactiver le capteur',
        it: 'Attiva o disattiva il sensore',
        es: 'Activar o desactivar el sensor',
        pl: 'Włącz lub wyłącz czujnik',
        uk: 'Увімкнути або вимкнути датчик',
        'zh-cn': '开启或关闭传感器',
    },
    motion: {
        en: 'Motion',
        de: 'Bewegung',
        ru: 'Движение',
        pt: 'Movimento',
        nl: 'Beweging',
        fr: 'Mouvement',
        it: 'Movimento',
        es: 'Movimiento',
        pl: 'Ruch',
        uk: 'Рух',
        'zh-cn': '运动',
    },
    temperature: {
        en: 'Temperature',
        de: 'Temperatur',
        ru: 'Температура',
        pt: 'Temperatura',
        nl: 'Temperatuur',
        fr: 'Température',
        it: 'Temperatura',
        es: 'Temperatura',
        pl: 'Temperatura',
        uk: 'Температура',
        'zh-cn': '温度',
    },
    lightLevel: {
        en: 'Light level',
        de: 'Lichtstärke',
        ru: 'Освещённость',
        pt: 'Nível de luz',
        nl: 'Lichtniveau',
        fr: 'Niveau de lumière',
        it: 'Livello di luce',
        es: 'Nivel de luz',
        pl: 'Natężenie światła',
        uk: 'Освітленість',
        'zh-cn': '光照强度',
    },
    daylight: {
        en: 'Daylight',
        de: 'Tageslicht',
        ru: 'Дневной свет',
        pt: 'Luz do dia',
        nl: 'Daglicht',
        fr: 'Lumière du jour',
        it: 'Luce diurna',
        es: 'Luz diurna',
        pl: 'Światło dzienne',
        uk: 'Денне світло',
        'zh-cn': '日光',
    },
    buttonEvent: {
        en: 'Button event',
        de: 'Tastenereignis',
        ru: 'Событие кнопки',
        pt: 'Evento do botão',
        nl: 'Knopgebeurtenis',
        fr: 'Événement du bouton',
        it: 'Evento pulsante',
        es: 'Evento del botón',
        pl: 'Zdarzenie przycisku',
        uk: 'Подія кнопки',
        'zh-cn': '按钮事件',
    },
    contact: {
        en: 'Contact',
        de: 'Kontakt',
        ru: 'Контакт',
        pt: 'Contacto',
        nl: 'Contact',
        fr: 'Contact',
        it: 'Contatto',
        es: 'Contacto',
        pl: 'Kontakt',
        uk: 'Контакт',
        'zh-cn': '接触',
    },
    open: {
        en: 'Open',
        de: 'Offen',
        ru: 'Открыт',
        pt: 'Aberto',
        nl: 'Open',
        fr: 'Ouvert',
        it: 'Aperto',
        es: 'Abierto',
        pl: 'Otwarty',
        uk: 'Відкрито',
        'zh-cn': '打开',
    },
    closed: {
        en: 'Closed',
        de: 'Geschlossen',
        ru: 'Закрыт',
        pt: 'Fechado',
        nl: 'Gesloten',
        fr: 'Fermé',
        it: 'Chiuso',
        es: 'Cerrado',
        pl: 'Zamknięty',
        uk: 'Закрито',
        'zh-cn': '关闭',
    },
    tamper: {
        en: 'Tamper alarm',
        de: 'Sabotagealarm',
        ru: 'Сигнал вскрытия',
        pt: 'Alarme de violação',
        nl: 'Sabotagealarm',
        fr: "Alarme d'autoprotection",
        it: 'Allarme manomissione',
        es: 'Alarma de manipulación',
        pl: 'Alarm sabotażowy',
        uk: 'Сигнал саботажу',
        'zh-cn': '防拆报警',
    },
    yes: {
        en: 'Yes',
        de: 'Ja',
        ru: 'Да',
        pt: 'Sim',
        nl: 'Ja',
        fr: 'Oui',
        it: 'Sì',
        es: 'Sí',
        pl: 'Tak',
        uk: 'Так',
        'zh-cn': '是',
    },
    no: {
        en: 'No',
        de: 'Nein',
        ru: 'Нет',
        pt: 'Não',
        nl: 'Nee',
        fr: 'Non',
        it: 'No',
        es: 'No',
        pl: 'Nie',
        uk: 'Ні',
        'zh-cn': '否',
    },
    type: {
        en: 'Type',
        de: 'Typ',
        ru: 'Тип',
        pt: 'Tipo',
        nl: 'Type',
        fr: 'Type',
        it: 'Tipo',
        es: 'Tipo',
        pl: 'Typ',
        uk: 'Тип',
        'zh-cn': '类型',
    },
    model: {
        en: 'Model',
        de: 'Modell',
        ru: 'Модель',
        pt: 'Modelo',
        nl: 'Model',
        fr: 'Modèle',
        it: 'Modello',
        es: 'Modelo',
        pl: 'Model',
        uk: 'Модель',
        'zh-cn': '型号',
    },
    manufacturer: {
        en: 'Manufacturer',
        de: 'Hersteller',
        ru: 'Производитель',
        pt: 'Fabricante',
        nl: 'Fabrikant',
        fr: 'Fabricant',
        it: 'Produttore',
        es: 'Fabricante',
        pl: 'Producent',
        uk: 'Виробник',
        'zh-cn': '制造商',
    },
    firmware: {
        en: 'Firmware',
        de: 'Firmware',
        ru: 'Прошивка',
        pt: 'Firmware',
        nl: 'Firmware',
        fr: 'Firmware',
        it: 'Firmware',
        es: 'Firmware',
        pl: 'Firmware',
        uk: 'Прошивка',
        'zh-cn': '固件',
    },
    states: {
        en: 'States',
        de: 'Datenpunkte',
        ru: 'Состояния',
        pt: 'Estados',
        nl: 'Toestanden',
        fr: 'États',
        it: 'Stati',
        es: 'Estados',
        pl: 'Stany',
        uk: 'Стани',
        'zh-cn': '状态',
    },
} satisfies Record<string, ioBroker.Translated>;

/**
 * @param obj channel or device object
 * @param states the states directly below it
 * @returns what the object is in Hue, or undefined if it is no device for the device manager
 */
function getKind(obj: ioBroker.Object, states: Map<string, ioBroker.StateObject> | undefined): Kind | undefined {
    const native = obj.native || {};
    if (obj.type === 'channel') {
        // groups carry the IDs of their lights
        if (Array.isArray(native.lights)) {
            return 'group';
        }
        const role = obj.common.role;
        if (role && LIGHT_ROLES.includes(role) && native.id !== undefined) {
            return 'light';
        }
        if (role && (SUPPORTED_SENSORS.includes(role) || SOFTWARE_SENSORS.includes(role))) {
            return 'sensor';
        }
        return undefined;
    }
    // contact sensors only exist in API v2: one device object with its services as states
    if (
        obj.type === 'device' &&
        native.data?.product_data &&
        [...(states?.values() ?? [])].some(state => state.common.role === 'sensor.contact')
    ) {
        return 'contact';
    }
    return undefined;
}

/**
 * @param device the device
 * @returns the name of the device in the Hue app
 */
function getDeviceName(device: HueDevice): string {
    const name: unknown = device.obj.native?.name;
    return (typeof name === 'string' && name) || getName(device.obj.common.name) || device.id.split('.').pop() || '';
}

/**
 * @param device the device
 * @param role role of the wanted state
 * @returns full ID of the first state with this role
 */
function findByRole(device: HueDevice, role: string): string | undefined {
    for (const [name, state] of device.states) {
        if (state.common.role === role) {
            return `${device.id}.${name}`;
        }
    }
    return undefined;
}

export default class HueDeviceManagement extends DeviceManagement {
    protected getInstanceInfo(): InstanceDetails {
        return { apiVersion: 'v3', identifierLabel: T.type, actions: [] };
    }

    protected async loadDevices(context: DeviceLoadContext<string>): Promise<void> {
        const devices = await this.collectDevices();
        context.setTotalDevices(devices.length);
        for (const device of devices) {
            context.addDevice(this.getInfo(device));
        }
    }

    protected async getDeviceDetails(id: string): Promise<DeviceDetails<string> | null> {
        const device = await this.loadDevice(id);
        if (!device) {
            return null;
        }

        const items: Record<string, Record<string, unknown>> = {};
        const addInfo = (label: ioBroker.Translated, data: unknown): void => {
            if (data !== undefined && data !== null && data !== '') {
                items[`_info${Object.keys(items).length}`] = {
                    type: 'staticInfo',
                    label,
                    data: typeof data === 'object' ? JSON.stringify(data) : data,
                    addColon: true,
                    xs: 12,
                    sm: 6,
                };
            }
        };

        const native = device.obj.native || {};
        if (device.kind === 'contact') {
            const product = native.data?.product_data || {};
            addInfo(T.type, product.product_name);
            addInfo(T.model, product.model_id);
            addInfo(T.manufacturer, product.manufacturer_name);
            addInfo(T.firmware, product.software_version);
        } else {
            addInfo({ en: 'Hue ID' }, native.id);
            addInfo(T.type, native.type);
            addInfo(T.model, native.modelid);
            addInfo(T.firmware, native.swversion);
            if (device.kind === 'group') {
                addInfo(T.lights, (native.lights as string[]).length);
            }
        }

        items._statesHeader = { type: 'header', text: T.states, size: 5, newLine: true };
        const names = [...device.states.keys()].sort();
        names.forEach((name, i) => {
            const state = device.states.get(name)!;
            items[`_state${i}`] = {
                type: 'state',
                oid: `${device.id}.${name}`,
                foreign: true,
                // the states of a contact sensor are named by their UUID
                label: device.kind === 'contact' ? getName(state.common.name) : name,
                noTranslation: true,
                addColon: true,
                readOnly: true,
                controlled: false,
                unit: state.common.unit,
                xs: 12,
                sm: 6,
            };
        });

        return { id, schema: { type: 'panel', items } as DeviceDetails<string>['schema'], data: {} };
    }

    /** Reads all lights, groups and sensors of this instance from the objects */
    private async collectDevices(): Promise<HueDevice[]> {
        const range = { startkey: `${this.adapter.namespace}.`, endkey: `${this.adapter.namespace}.香` };
        const [channels, devices, states] = await Promise.all([
            this.adapter.getObjectViewAsync('system', 'channel', range),
            this.adapter.getObjectViewAsync('system', 'device', range),
            this.adapter.getObjectViewAsync('system', 'state', range),
        ]);

        const children = new Map<string, Map<string, ioBroker.StateObject>>();
        for (const row of states.rows) {
            const pos = row.id.lastIndexOf('.');
            const parent = row.id.substring(0, pos);
            let list = children.get(parent);
            if (!list) {
                list = new Map();
                children.set(parent, list);
            }
            list.set(row.id.substring(pos + 1), row.value);
        }

        const result: HueDevice[] = [];
        for (const row of [...channels.rows, ...devices.rows]) {
            const kind = getKind(row.value, children.get(row.id));
            if (kind) {
                result.push({ id: row.id, kind, obj: row.value, states: children.get(row.id) ?? new Map() });
            }
        }
        return result.sort(
            (a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || getDeviceName(a).localeCompare(getDeviceName(b)),
        );
    }

    /**
     * @param id full ID of the device
     * @returns the device, if it is a light, group or sensor of this instance
     */
    private async loadDevice(id: string): Promise<HueDevice | undefined> {
        if (!id.startsWith(`${this.adapter.namespace}.`)) {
            return undefined;
        }
        const obj = await this.adapter.getForeignObjectAsync(id);
        if (obj?.type !== 'channel' && obj?.type !== 'device') {
            return undefined;
        }
        const view = await this.adapter.getObjectViewAsync('system', 'state', {
            startkey: `${id}.`,
            endkey: `${id}.香`,
        });
        const states = new Map<string, ioBroker.StateObject>();
        for (const row of view.rows) {
            const name = row.id.substring(id.length + 1);
            // only the direct children belong to the device
            if (!name.includes('.')) {
                states.set(name, row.value);
            }
        }
        const kind = getKind(obj, states);
        return kind ? { id, kind, obj, states } : undefined;
    }

    private getInfo(device: HueDevice): DeviceInfo<string> {
        const native = device.obj.native || {};
        const info: DeviceInfo<string> = {
            id: device.id,
            name: getDeviceName(device),
            status: this.getStatus(device),
            hasDetails: true,
        };

        switch (device.kind) {
            case 'light':
                info.identifier = native.type;
                info.model = native.modelid;
                info.icon = device.obj.common.role === 'switch' ? ICONS.plug : ICONS.light;
                info.group = { key: 'lights', name: T.lights, icon: ICONS.light };
                info.controls = this.getLightControls(device);
                info.actions = device.states.has('alert') ? [this.getIdentifyAction()] : undefined;
                break;

            case 'group':
                info.identifier = native.type;
                info.icon = native.type === 'Room' ? ICONS.room : ICONS.zone;
                info.group = { key: 'groups', name: T.groups, icon: ICONS.room };
                info.controls = this.getLightControls(device);
                info.actions = device.states.has('alert') ? [this.getIdentifyAction()] : undefined;
                break;

            case 'sensor':
                info.identifier = native.type;
                info.model = native.modelid;
                info.icon = SENSOR_ICONS[native.type] ?? ICONS.software;
                info.group = { key: 'sensors', name: T.sensors, icon: ICONS.motion };
                info.controls = this.getSensorControls(device);
                if (device.states.has('on')) {
                    // the sensor can be switched off in the Hue app and here: `on` follows both
                    info.enabled = { stateId: `${device.id}.on` };
                    info.actions = [this.getEnableAction()];
                }
                break;

            case 'contact': {
                const product = native.data?.product_data || {};
                info.identifier = product.product_name;
                info.model = product.model_id;
                info.manufacturer = product.manufacturer_name;
                info.icon = ICONS.door;
                info.group = { key: 'sensors', name: T.sensors, icon: ICONS.motion };
                info.controls = this.getContactControls(device);
                break;
            }
        }

        return info;
    }

    private getStatus(device: HueDevice): DeviceStatus | undefined {
        const status: Exclude<DeviceStatus, string> = {};
        if (device.states.has('reachable')) {
            status.connection = { stateId: `${device.id}.reachable`, mapping: CONNECTION };
        }
        const battery = device.states.has('battery') ? `${device.id}.battery` : findByRole(device, 'value.battery');
        if (battery) {
            status.battery = { stateId: battery };
        }
        return Object.keys(status).length ? status : undefined;
    }

    /** Lights and groups: on, brightness and, if there is one, color temperature */
    private getLightControls(device: HueDevice): DeviceControl<string>[] {
        const controls: DeviceControl<string>[] = [];
        if (device.states.has('on')) {
            controls.push(this.getWritableControl(device, 'on', { type: 'switch' }));
        }
        if (device.states.has('level')) {
            controls.push(
                this.getWritableControl(device, 'level', {
                    type: 'slider',
                    label: T.brightness,
                    min: 0,
                    max: 100,
                    step: 1,
                    unit: '%',
                }),
            );
        }
        const ct = device.states.get('ct');
        if (ct) {
            controls.push(
                this.getWritableControl(device, 'ct', {
                    type: 'slider',
                    label: T.colorTemperature,
                    min: ct.common.min ?? MIN_CT,
                    max: ct.common.max ?? MAX_CT,
                    step: 10,
                    unit: 'K',
                }),
            );
        }
        return controls;
    }

    private getSensorControls(device: HueDevice): DeviceControl<string>[] {
        const controls: DeviceControl<string>[] = [];
        const add = (name: string, control: Omit<DeviceControl<string>, 'id' | 'type' | 'stateId'>): void => {
            if (device.states.has(name)) {
                controls.push({ id: name, type: 'info', stateId: `${device.id}.${name}`, ...control });
            }
        };
        add('presence', { label: T.motion, textTrue: T.yes, textFalse: T.no });
        add('temperature', { label: T.temperature, unit: '°C' });
        add('lightlevel', { label: T.lightLevel });
        add('daylight', { label: T.daylight, textTrue: T.yes, textFalse: T.no });
        add('buttonevent', { label: T.buttonEvent });
        return controls;
    }

    private getContactControls(device: HueDevice): DeviceControl<string>[] {
        const controls: DeviceControl<string>[] = [];
        const contact = findByRole(device, 'sensor.contact');
        if (contact) {
            // true means "no_contact", see contactToStateVal in main.ts
            controls.push({
                id: 'contact',
                type: 'info',
                stateId: contact,
                label: T.contact,
                textTrue: T.open,
                textFalse: T.closed,
            });
        }
        const tamper = findByRole(device, 'sensor.alarm');
        if (tamper) {
            controls.push({
                id: 'tamper',
                type: 'info',
                stateId: tamper,
                label: T.tamper,
                textTrue: T.yes,
                textFalse: T.no,
            });
        }
        return controls;
    }

    /**
     * A control, which writes into a state of the device. The adapter sends the change to the bridge.
     *
     * @param device the device
     * @param name last part of the state ID
     * @param control type, label and limits of the control
     */
    private getWritableControl(
        device: HueDevice,
        name: string,
        control: Omit<DeviceControl<string>, 'id' | 'stateId' | 'handler'>,
    ): DeviceControl<string> {
        const stateId = `${device.id}.${name}`;
        return {
            ...control,
            id: name,
            stateId,
            handler: (_deviceId: string, _controlId: string, value: ControlState) => this.writeState(stateId, value),
        };
    }

    private async writeState(stateId: string, value: ControlState): Promise<ioBroker.State> {
        await this.adapter.setForeignStateAsync(stateId, value);
        const now = Date.now();
        return { val: value, ack: false, ts: now, lc: now, from: `system.adapter.${this.adapter.namespace}`, q: 0 };
    }

    /** Lets a light or all lights of a group blink once */
    private getIdentifyAction(): DeviceAction<string> {
        return {
            id: 'identify',
            icon: 'identify',
            description: T.identify,
            handler: async (deviceId: string) => {
                await this.adapter.setForeignStateAsync(`${deviceId}.alert`, 'select');
                return { refresh: 'none' };
            },
        };
    }

    /** Switches a sensor on or off, like the switch in the Hue app */
    private getEnableAction(): DeviceAction<string> {
        return {
            id: ACTIONS.ENABLE_DISABLE,
            description: T.enable,
            handler: async (deviceId: string) => {
                const state = await this.adapter.getForeignStateAsync(`${deviceId}.on`);
                await this.adapter.setForeignStateAsync(`${deviceId}.on`, !state?.val);
                // the card follows the state
                return { refresh: 'none' };
            },
        };
    }
}
