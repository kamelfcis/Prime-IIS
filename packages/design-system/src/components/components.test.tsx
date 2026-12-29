import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import {
  Button,
  cn,
  ConfirmDialog,
  DataTable,
  Field,
  Input,
  MediaPicker,
  Pagination,
  Select,
  UiProvider,
} from '../index';

const show = (children: ReactNode, language: 'ar' | 'en' = 'en') =>
  render(<UiProvider language={language}>{children}</UiProvider>);

describe('cn', () => {
  it('keeps a text size and a text colour together', () => {
    expect(cn('text-small text-foreground', 'text-white')).toBe('text-small text-white');
    expect(cn('text-small', 'text-body')).toBe('text-body');
  });
});

describe('Button', () => {
  it('does not submit a form by accident', () => {
    show(<Button>Edit</Button>);
    expect(screen.getByRole('button')).toHaveAttribute('type', 'button');
  });

  it('blocks a second click while loading', async () => {
    const click = vi.fn();
    show(
      <Button loading onClick={click}>
        Save
      </Button>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(click).not.toHaveBeenCalled();
    expect(screen.getByRole('button')).toHaveAttribute('aria-busy', 'true');
  });
});

describe('Field', () => {
  it('connects label, hint and error to the control', () => {
    show(
      <Field label="Email" hint="Work email" error="Enter an email" required>
        {(control) => <Input type="email" {...control} />}
      </Field>,
    );
    const input = screen.getByRole('textbox', { name: 'Email' });
    expect(input).toBeInvalid();
    expect(input).toBeRequired();
    expect(input).toHaveAccessibleDescription('Work email Enter an email');
    expect(input).toHaveAttribute('dir', 'ltr');
  });
});

describe('Select', () => {
  it('works with the keyboard', async () => {
    const change = vi.fn();
    show(
      <Select
        aria-label="Category"
        onValueChange={change}
        options={[
          { value: 'motors', label: 'Motors' },
          { value: 'drives', label: 'Drives' },
        ]}
      />,
    );
    await userEvent.tab();
    await userEvent.keyboard('{Enter}');
    await userEvent.click(await screen.findByRole('option', { name: 'Drives' }));
    expect(change).toHaveBeenCalledWith('drives');
  });
});

describe('ConfirmDialog', () => {
  const dialog = (onConfirm: () => Promise<void> | void) => (
    <ConfirmDialog
      trigger={<Button>Open</Button>}
      title="Delete?"
      description="It cannot be undone."
      confirmLabel="Delete service"
      failedMessage="Nothing was deleted."
      onConfirm={onConfirm}
    />
  );

  it('does nothing when cancelled, and returns focus', async () => {
    const confirm = vi.fn();
    show(dialog(confirm));
    await userEvent.click(screen.getByRole('button', { name: 'Open' }));
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(confirm).not.toHaveBeenCalled();
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(screen.getByRole('button', { name: 'Open' })).toHaveFocus();
  });

  it('closes after success', async () => {
    show(dialog(async () => {}));
    await userEvent.click(screen.getByRole('button', { name: 'Open' }));
    await userEvent.click(screen.getByRole('button', { name: 'Delete service' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
  });

  it('stays open and says so when it fails', async () => {
    show(dialog(() => Promise.reject(new Error('offline'))));
    await userEvent.click(screen.getByRole('button', { name: 'Open' }));
    await userEvent.click(screen.getByRole('button', { name: 'Delete service' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Nothing was deleted.');
    expect(screen.getByRole('alertdialog')).toBeVisible();
  });
});

describe('DataTable', () => {
  const columns = [
    { id: 'name', header: 'Name', cell: (row: { name: string }) => row.name, primary: true },
  ];
  it('shows the empty state instead of an empty table', () => {
    show(
      <DataTable caption="Parts" columns={columns} rows={[]} rowKey={() => 1} empty="No parts" />,
    );
    expect(screen.getByText('No parts')).toBeVisible();
    expect(screen.queryByRole('table')).toBeNull();
  });
  it('names the table', () => {
    show(
      <DataTable
        caption="Parts"
        columns={columns}
        rows={[{ name: 'Motor' }]}
        rowKey={(row) => row.name}
        empty={null}
      />,
    );
    const table = screen.getByRole('table', { name: 'Parts' });
    expect(within(table).getByRole('cell', { name: 'Motor' })).toBeVisible();
  });
});

describe('Pagination', () => {
  it('stops at both ends', () => {
    const { rerender } = show(<Pagination page={1} totalPages={2} onPageChange={() => {}} />);
    expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled();
    rerender(
      <UiProvider language="en">
        <Pagination page={2} totalPages={2} onPageChange={() => {}} />
      </UiProvider>,
    );
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
  });
  it('disappears when there is one page', () => {
    show(<Pagination page={1} totalPages={1} onPageChange={() => {}} />);
    expect(screen.queryByRole('navigation')).toBeNull();
  });
  it('speaks Arabic', () => {
    show(<Pagination page={1} totalPages={3} onPageChange={() => {}} />, 'ar');
    expect(screen.getByText('صفحة 1 من 3')).toBeVisible();
  });
});

describe('MediaPicker', () => {
  const props = { trigger: <Button>Pick</Button>, onSelect: () => {}, onRetry: () => {} };
  it('offers a retry when the library cannot load', async () => {
    const retry = vi.fn();
    show(<MediaPicker {...props} items={[]} status="failed" onRetry={retry} />);
    await userEvent.click(screen.getByRole('button', { name: 'Pick' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalledOnce();
  });
  it('returns the chosen picture and closes', async () => {
    const select = vi.fn();
    const item = { id: 'm1', thumbnailUrl: '/m.webp', alt: 'Motor' };
    show(<MediaPicker {...props} items={[item]} status="ready" onSelect={select} />);
    await userEvent.click(screen.getByRole('button', { name: 'Pick' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Motor' }));
    expect(select).toHaveBeenCalledWith(item);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
});
