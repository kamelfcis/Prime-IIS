import { Button, Input } from '@prime/design-system';
import { Eye, EyeOff } from 'lucide-react';
import { useState, type ComponentProps } from 'react';
import { useText, type Texts } from '../lib/i18n';

const TEXT: Texts<{ show: string; hide: string }> = {
  ar: { show: 'أظهر كلمة المرور', hide: 'أخفِ كلمة المرور' },
  en: { show: 'Show password', hide: 'Hide password' },
};

export function PasswordInput(props: Omit<ComponentProps<typeof Input>, 'type' | 'dir'>) {
  const text = useText(TEXT);
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;
  return (
    <div className="flex gap-2">
      <Input
        type={visible ? 'text' : 'password'}
        dir="ltr"
        autoCapitalize="none"
        spellCheck={false}
        {...props}
      />
      <Button
        size="icon"
        aria-label={visible ? text.hide : text.show}
        onClick={() => setVisible(!visible)}
      >
        <Icon aria-hidden />
      </Button>
    </div>
  );
}
