import { ArrowUpRight, Plus, Trash2 } from 'lucide-react';
import { SelectControl } from '../components/ui/select';
import { socialOptions, socialPlatforms, socialUrl, type SocialLink, type SocialPlatform } from '../shared/social';
import { uiText } from '../shared/typography';
import { Field } from './fields';

export function ClientSocialEditor({ links, change }: { links: SocialLink[]; change: (links: SocialLink[]) => void }) {
  const unused = socialPlatforms.filter((platform) => !links.some((link) => link.platform === platform));
  const update = (index: number, patch: Partial<SocialLink>) =>
    change(links.map((link, position) => position === index ? { ...link, ...patch } : link));
  return <section className="client-social-editor" aria-label={uiText("Соцсети и мессенджеры")}>
    <div className="form-section-heading">
      <h3>{uiText('Соцсети и мессенджеры')}</h3>
      {unused.length > 0 && <button type="button" className="text-button"
        onClick={() => change([...links, { platform: unused[0], value: '' }])}>
        <Plus size={16} /> Добавить контакт
      </button>}
    </div>
    {links.map((link, index) => <div className="social-field-row" key={index}>
      <Field label="Сервис">
        <SelectControl value={link.platform}
          onChange={(event) => update(index, { platform: event.target.value as SocialPlatform })}>
          {socialPlatforms.map((platform) => (
            <option key={platform} value={platform} disabled={platform !== link.platform && !unused.includes(platform)}>
              {socialOptions[platform].label}
            </option>
          ))}
        </SelectControl>
      </Field>
      <Field label={uiText("Ссылка или контакт")}>
        <input required value={link.value} maxLength={2048} autoComplete="off"
          placeholder={uiText(socialOptions[link.platform].placeholder)}
          onChange={(event) => update(index, { value: event.target.value })} />
      </Field>
      <button type="button" className="icon-button" aria-label={uiText(`Удалить контакт ${socialOptions[link.platform].label}`)}
        onClick={() => change(links.filter((_, position) => position !== index))}><Trash2 size={17} /></button>
    </div>)}
  </section>;
}

export function ClientSocialLinks({ links, details = false }: { links: SocialLink[]; details?: boolean }) {
  if (!links.length) return null;
  return <div className={`social-links ${details ? 'social-links-detail' : ''}`}>
    {links.map(({ platform, value }) => {
      const url = socialUrl(platform, value);
      if (!url) return null;
      return <a key={platform} href={url} target="_blank" rel="noopener noreferrer" title={value}>
        <span>{socialOptions[platform].label}</span>
        {details && <small>{value}</small>}
        <ArrowUpRight size={14} aria-hidden="true" />
      </a>;
    })}
  </div>;
}
