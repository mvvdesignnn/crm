import { useRef, useState } from 'react';
import { ImagePlus, Trash2 } from 'lucide-react';
import { avatarDataPattern, maxAvatarLength } from '../shared/avatar';
import { uiText } from '../shared/typography';

export function ClientAvatar({ name, avatar, large = false }: { name: string; avatar?: string | null; large?: boolean }) {
  const [failed, setFailed] = useState<string | null>(null);
  const initials = name.trim().split(/\s+/).slice(0, 2).map((word) => Array.from(word)[0] ?? '').join('').toLocaleUpperCase('ru');
  return <span className={`avatar client-avatar ${large ? 'client-avatar-large' : ''}`.trim()} aria-hidden="true">
    {avatar && failed !== avatar ? <img src={avatar} alt="" onError={() => setFailed(avatar)} /> : initials || '—'}
  </span>;
}

async function prepareAvatar(file: File) {
  if (!/^image\/(png|jpeg|webp|gif)$/i.test(file.type) || file.size > 12 * 1024 * 1024)
    throw new Error('Выбери PNG, JPEG, WebP или GIF размером до 12 МБ');
  const image = await createImageBitmap(file);
  try {
    const side = Math.min(image.width, image.height);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = Math.min(256, side);
    const context = canvas.getContext('2d');
    if (!context || !side) throw new Error('Не удалось обработать фото');
    context.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, canvas.width, canvas.height);
    const value = canvas.toDataURL('image/webp', 0.86);
    if (value.length > maxAvatarLength || !avatarDataPattern.test(value)) throw new Error('Не удалось сохранить аватарку');
    return value;
  } finally { image.close(); }
}

export function AvatarEditor({ name, avatar, change, setBusy }: {
  name: string; avatar: string | null; change: (avatar: string | null) => void; setBusy: (busy: boolean) => void;
}) {
  const picker = useRef<HTMLInputElement>(null);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState('');
  return <div className="avatar-editor">
    <ClientAvatar name={name} avatar={avatar} large />
    <div>
      <div className="avatar-actions">
        <button type="button" className="secondary" disabled={reading} onClick={() => picker.current?.click()}>
          <ImagePlus size={16} /> {reading ? 'Открываем фото…' : avatar ? 'Заменить фото' : 'Добавить фото'}
        </button>
        {avatar && <button type="button" className="icon-button" disabled={reading} aria-label="Удалить фото"
          onClick={() => { change(null); setError(''); }}><Trash2 size={16} /></button>}
      </div>
      {error && <p className="form-hint avatar-error" role="alert">{uiText(error)}</p>}
    </div>
    <input type="file" hidden ref={picker} accept="image/png,image/jpeg,image/webp,image/gif" onChange={async (event) => {
      const file = event.target.files?.[0];
      event.target.value = '';
      if (!file) return;
      setReading(true); setBusy(true); setError('');
      try { change(await prepareAvatar(file)); }
      catch (cause) { setError(cause instanceof Error && cause.message.startsWith('Выбери') ? cause.message : 'Не удалось прочитать фото. Выбери другой файл'); }
      finally { setReading(false); setBusy(false); }
    }} />
  </div>;
}
