/**
 * Tests whether the given variable is a real object and not an Array
 *
 * @param it The variable to test
 */
export function isObject(it: unknown): it is Record<string, any> {
    return Object.prototype.toString.call(it) === '[object Object]';
}

/**
 * Returns the name of an object as text, also if it is translated into several languages
 *
 * @param name The common.name of an object
 */
export function getName(name: ioBroker.StringOrTranslated | undefined): string {
    if (name && typeof name === 'object') {
        return name.en || Object.values(name).find(text => !!text) || '';
    }
    return name || '';
}

/**
 * Adds `unreach`, the inverse of `reachable`, to the states of a light or sensor.
 * The type detector (devices, iot, matter, ...) recognizes the reachability of a device only by
 * `UNREACH` (role `indicator.maintenance.unreach`, true = not reachable). `reachable` stays for scripts and views.
 *
 * @param states the states of a light or sensor, by their name
 */
export function addUnreach(states: Record<string, any>): void {
    if (typeof states.reachable === 'boolean') {
        states.unreach = !states.reachable;
    }
}
