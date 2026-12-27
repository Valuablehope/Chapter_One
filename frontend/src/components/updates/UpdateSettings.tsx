import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import Button from '../ui/Button';
import { useTranslation } from '../../i18n/I18nContext';

type Status = { status: string; percent?: number; version?: string };

const CHECKING = ['checking', 'downloading'];
const INSTALLING = ['backing-up', 'backup-done', 'backup-skipped'];

/** Admin settings for app updates on the till this screen is open on. */
export default function UpdateSettings() {
  const { t } = useTranslation();
  const api = window.electronAPI;
  const available = !!api?.getAutoUpdate && !!api.setAutoUpdate && !!api.checkForUpdates;
  const [on, setOn] = useState<boolean | null>(null);
  const [version, setVersion] = useState('');
  const [state, setState] = useState<Status>({ status: 'checking' });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!available) return;
    const onStatus = (next: Status) => setState(next);
    api.ipcRenderer?.on('updater:status', onStatus);
    Promise.all([api.getAutoUpdate!(), api.getVersion(), api.getUpdateStatus?.()])
      .then(([auto, current, status]) => {
        setOn(auto);
        setVersion(current);
        if (status) setState(status);
      })
      .catch(() => toast.error(t('updates.load_failed')));
    return () => api.ipcRenderer?.removeListener('updater:status', onStatus);
    // Only when the settings open
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!available) return <p className="text-sm text-gray-500">{t('updates.desktop_only')}</p>;
  if (on === null) return <p className="text-sm text-gray-400">{t('updates.loading')}</p>;

  const toggle = async () => {
    setSaving(true);
    try {
      setOn(await api.setAutoUpdate!(!on));
      toast.success(t(on ? 'updates.off_toast' : 'updates.on_toast'));
    } catch {
      toast.error(t('updates.save_failed'));
    } finally {
      setSaving(false);
    }
  };

  const install = () => {
    if (window.confirm(t('updates.confirm_install'))) api.installUpdate?.();
  };

  const installing = INSTALLING.includes(state.status);
  const known = [...CHECKING, ...INSTALLING, 'ready', 'error', 'offline', 'off', 'up-to-date'];
  const message = t(`updates.status.${(known.includes(state.status) ? state.status : 'up-to-date').replace(/-/g, '_')}`, {
    percent: Math.round(state.percent ?? 0),
    version: state.version ?? '',
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-4 rounded-lg border border-gray-200 p-3">
        <div>
          <p className="text-sm font-bold text-gray-900" id="auto-update-switch">{t('updates.switch')}</p>
          <p className="text-xs text-gray-500">{t(on ? 'updates.on' : 'updates.off')}</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-labelledby="auto-update-switch"
          disabled={saving}
          onClick={toggle}
          className={`relative inline-flex h-6 w-11 flex-shrink-0 items-center rounded-full transition-colors disabled:opacity-50 ${on ? 'bg-secondary-500' : 'bg-gray-300'}`}
        >
          <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${on ? 'translate-x-6 rtl:-translate-x-6' : 'translate-x-1 rtl:-translate-x-1'}`} />
        </button>
      </div>

      <div className="text-sm text-gray-700" role="status">
        <p className="font-semibold">{t('updates.current', { version })}</p>
        <p className="text-xs text-gray-500">{message}</p>
      </div>

      {state.status === 'ready' ? (
        <Button size="sm" onClick={install}>{t('updates.install')}</Button>
      ) : (
        <Button
          size="sm"
          variant="outline"
          disabled={installing}
          isLoading={CHECKING.includes(state.status)}
          onClick={() => api.checkForUpdates!()}
        >
          {t('updates.check')}
        </Button>
      )}
      <p className="text-xs text-gray-400">{t('updates.till_only')}</p>
    </div>
  );
}
