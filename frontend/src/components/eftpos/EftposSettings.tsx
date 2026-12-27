import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import Button from '../ui/Button';
import { EftposConfig, eftposService, errorMessage } from '../../services/eftposService';

const field = 'mt-1 w-full rounded-lg border border-gray-200 bg-white px-3 py-2.5 text-sm font-medium text-gray-800 outline-none focus:ring-2 focus:ring-secondary-500/30';

/** Admin settings for card payments on the till this screen is open on. */
export default function EftposSettings() {
  const [config, setConfig] = useState<EftposConfig | null>(null);
  const [loadError, setLoadError] = useState('');
  const [saved, setSaved] = useState('');
  const [busy, setBusy] = useState<'save' | 'test' | null>(null);

  useEffect(() => {
    eftposService.getConfig()
      .then((c) => { setConfig(c); setSaved(JSON.stringify(c)); })
      .catch((error) => setLoadError(errorMessage(error, 'The settings could not be loaded')));
  }, []);

  if (loadError) return <p role="alert" className="text-sm text-red-700">{loadError}</p>;
  if (!config) return <p className="text-sm text-gray-400">Loading…</p>;

  const set = (patch: Partial<EftposConfig>) => setConfig({ ...config, ...patch });
  const changed = JSON.stringify(config) !== saved;

  const save = async (next: EftposConfig) => {
    setBusy('save');
    try {
      const result = await eftposService.updateConfig(next);
      setConfig(result);
      setSaved(JSON.stringify(result));
      toast.success(result.eftpos_enabled ? 'Linkly is on for this till' : 'Linkly is off for this till');
    } catch (error) {
      toast.error(errorMessage(error, 'The settings could not be saved'));
    } finally {
      setBusy(null);
    }
  };

  const test = async () => {
    setBusy('test');
    try {
      const result = await eftposService.testTerminal();
      if (result.loggedOn) toast.success('The card terminal is ready');
      else toast.error(`The terminal answered, but isn’t ready: ${result.responseText || 'not logged on'}`);
    } catch (error) {
      toast.error(errorMessage(error, 'The card terminal did not answer'));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-4 rounded-lg border border-gray-200 p-3">
        <div>
          <p className="text-sm font-bold text-gray-900" id="linkly-switch">Linkly card payments</p>
          <p className="text-xs text-gray-500">
            {config.eftpos_enabled
              ? 'Card payments on this till go to the card terminal.'
              : 'Off: the checkout works as before and the card terminal isn’t used.'}
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={config.eftpos_enabled}
          aria-labelledby="linkly-switch"
          disabled={!!busy}
          onClick={() => save({ ...config, eftpos_enabled: !config.eftpos_enabled })}
          className={`relative inline-flex h-6 w-11 flex-shrink-0 items-center rounded-full transition-colors disabled:opacity-50 ${config.eftpos_enabled ? 'bg-secondary-500' : 'bg-gray-300'}`}
        >
          <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${config.eftpos_enabled ? 'translate-x-6' : 'translate-x-1'}`} />
        </button>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="text-xs font-semibold text-gray-600">
          EFT-Client address
          <input className={field} value={config.eftpos_host} onChange={(e) => set({ eftpos_host: e.target.value })} />
        </label>
        <label className="text-xs font-semibold text-gray-600">
          Port
          <input className={field} type="number" value={config.eftpos_port} onChange={(e) => set({ eftpos_port: Number(e.target.value) })} />
        </label>
        <label className="text-xs font-semibold text-gray-600">
          Card receipts
          <select className={field} value={config.eftpos_receipt_mode} onChange={(e) => set({ eftpos_receipt_mode: e.target.value })}>
            <option value="0">Printed by the POS</option>
            <option value="9">Printed by the card terminal</option>
          </select>
        </label>
        <label className="flex items-center gap-2 self-end pb-2.5 text-sm text-gray-700">
          <input type="checkbox" checked={config.eftpos_tipping} onChange={(e) => set({ eftpos_tipping: e.target.checked })} />
          Ask for a tip on the terminal
        </label>
      </div>

      <div className="flex gap-2">
        <Button size="sm" disabled={!changed || !!busy} isLoading={busy === 'save'} onClick={() => save(config)}>Save</Button>
        <Button size="sm" variant="outline" disabled={changed || !!busy} isLoading={busy === 'test'} onClick={test}>Test connection</Button>
      </div>
      <p className="text-xs text-gray-400">These settings are for this till only. With more than one till, pair each one first under This Terminal.</p>
    </div>
  );
}
