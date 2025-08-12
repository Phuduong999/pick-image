import React, { useEffect, useMemo, useState } from 'react';
import ReactDOM from 'react-dom/client';
import '@mantine/core/styles.css';
import '@mantine/notifications/styles.css';
import {
  MantineProvider,
  Container,
  Stack,
  Title,
  Text,
  Group,
  Card,
  Divider,
  SegmentedControl,
  Slider,
  TextInput,
  Switch,
  Button,
  Kbd,
  Alert,
  ThemeIcon,
  ActionIcon,
  useMantineColorScheme,
} from '@mantine/core';
import { Notifications, notifications } from '@mantine/notifications';
import { ModalsProvider } from '@mantine/modals';
import { IconCheck, IconInfoCircle, IconSun, IconMoon } from '@tabler/icons-react';
import type { ExtensionSettings } from '../shared/types';
import { DEFAULT_SETTINGS } from '../shared/types';

function OptionsApp() {
  const [settings, setSettings] = useState<ExtensionSettings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const result = await chrome.storage.sync.get('settings');
        const loaded = { ...DEFAULT_SETTINGS, ...result.settings } as ExtensionSettings;
        setSettings(loaded);
      } catch (e) {
        console.error('Failed to load settings', e);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const update = <K extends keyof ExtensionSettings>(key: K, value: ExtensionSettings[K]) =>
    setSettings((prev) => ({ ...prev, [key]: value }));

  const qualityMarks = useMemo(
    () => [
      { value: 10, label: '10%' },
      { value: 50, label: '50%' },
      { value: 90, label: '90%' },
    ],
    []
  );

  const save = async () => {
    try {
      setSaving(true);
      await chrome.storage.sync.set({ settings });
      notifications.show({
        title: 'Đã lưu cài đặt',
        message: 'Thiết lập của bạn đã được lưu lại.',
        color: 'teal',
        icon: <IconCheck size={18} />,
        autoClose: 2000,
      });
    } catch (e) {
      notifications.show({
        title: 'Lỗi khi lưu',
        message: 'Vui lòng thử lại.',
        color: 'red',
      });
      console.error('Failed to save settings', e);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <Container size={600} pt={40}>
        <Text c="dimmed">Đang tải cài đặt...</Text>
      </Container>
    );
  }

  const { colorScheme, setColorScheme } = useMantineColorScheme();

  return (
    <Container size={700} py={32}>
      <Stack gap="lg">
        <Group justify="space-between" align="flex-start">
          <div>
            <Title order={2}>Quick Image 700x700 Saver — Options</Title>
            <Text c="dimmed">Tùy chỉnh cách xử lý và lưu ảnh.</Text>
          </div>
          <ActionIcon
            variant="subtle"
            radius="md"
            size="lg"
            aria-label="Toggle color scheme"
            onClick={() => setColorScheme(colorScheme === 'dark' ? 'light' : 'dark')}
            title="Toggle dark / light"
          >
            {colorScheme === 'dark' ? <IconSun size={18} /> : <IconMoon size={18} />}
          </ActionIcon>
        </Group>

        <Card withBorder radius="md" p="lg">
          <Stack gap="md">
            <div>
              <Text fw={600} mb={8}>Output format</Text>
              <SegmentedControl
                value={settings.format}
                onChange={(v) => update('format', v as ExtensionSettings['format'])}
                data={[
                  { label: 'PNG', value: 'png' },
                  { label: 'JPG', value: 'jpg' },
                  { label: 'WEBP', value: 'webp' },
                ]}
              />
            </div>

            {(settings.format === 'jpg' || settings.format === 'webp') && (
              <div>
                <Group justify="space-between" mb={8}>
                  <Text fw={500}>Quality</Text>
                  <Text c="dimmed">{Math.round(settings.quality * 100)}%</Text>
                </Group>
                <Slider
                  min={0.1}
                  max={1}
                  step={0.1}
                  value={settings.quality}
                  onChange={(val) => update('quality', val)}
                  label={(val) => `${Math.round((val as number) * 100)}%`}
                  marks={qualityMarks}
                />
                <Group justify="space-between">
                  <Text size="xs" c="dimmed">Lower quality (smaller file)</Text>
                  <Text size="xs" c="dimmed">Higher quality (larger file)</Text>
                </Group>
              </div>
            )}

            <div>
              <Text fw={600} mb={8}>Filename template</Text>
              <TextInput
                value={settings.filenameTemplate}
                onChange={(e) => update('filenameTemplate', e.currentTarget.value)}
                leftSection={<span style={{ fontFamily: 'monospace' }}>ƒ</span>}
                styles={{ input: { fontFamily: 'monospace' } }}
              />
              <Text size="xs" c="dimmed" mt={6}>
                Placeholders: {'{hostname}'} • {'{yyyy-mm-dd}'} • {'{HHMMss}'}
              </Text>
              <Text size="xs" c="dimmed" mt={4}>
                Preview: example.com_2024-01-15_143022_700x700.{settings.format}
              </Text>
            </div>

            <div>
              <Group justify="space-between">
                <div>
                  <Text fw={600}>Batch mode</Text>
                  <Text size="sm" c="dimmed">Chọn nhiều ảnh liên tục không thoát chế độ pick.</Text>
                </div>
                <Switch
                  checked={settings.batchMode}
                  onChange={(e) => update('batchMode', e.currentTarget.checked)}
                />
              </Group>
            </div>

            <Group justify="center" mt="sm">
              <Button onClick={save} loading={saving}>
                {saving ? 'Đang lưu...' : 'Save settings'}
              </Button>
            </Group>
          </Stack>
        </Card>

        <Card withBorder radius="md" p="lg">
          <Stack gap="sm">
            <Text fw={600}>How to use</Text>
            <Text c="dimmed" size="sm">
              Dùng <Kbd>Cmd</Kbd> + <Kbd>Shift</Kbd> + <Kbd>Y</Kbd> để bắt đầu chọn ảnh (macOS)
            </Text>
            <Text c="dimmed" size="sm">Hover để thấy overlay, click để lưu ảnh 700x700</Text>
            <Text c="dimmed" size="sm">
              Giữ <Kbd>Alt</Kbd> khi click để bật batch tạm thời; <Kbd>Esc</Kbd> hoặc right-click để thoát
            </Text>
            <Divider my={4} />
            <Alert
              radius="md"
              variant="light"
              color="yellow"
              title="Lưu ý"
              icon={<ThemeIcon variant="light" color="yellow"><IconInfoCircle size={16} /></ThemeIcon>}
            >
              Một số ảnh có thể bị chặn bởi CORS và không thể lưu — đây là giới hạn bảo mật của trình duyệt.
            </Alert>
          </Stack>
        </Card>
      </Stack>
    </Container>
  );
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <MantineProvider
      defaultColorScheme="auto"
      theme={{
        primaryColor: 'indigo',
        defaultRadius: 'md',
        respectReducedMotion: true,
        focusRing: 'auto',
        cursorType: 'pointer',
        components: {
          Button: {
            defaultProps: { radius: 'md', variant: 'filled' },
            styles: (theme) => ({
              root: {
                transition: 'transform 120ms ease, box-shadow 120ms ease',
                '&:hover': { transform: 'translateY(-1px)', boxShadow: theme.shadows.sm },
                '&:active': { transform: 'translateY(0)' },
              },
            }),
          },
          Tooltip: { defaultProps: { withArrow: true } },
          Modal: { defaultProps: { radius: 'md', centered: true } },
          TextInput: { defaultProps: { radius: 'md' } },
          Select: { defaultProps: { radius: 'md' } },
          Card: { defaultProps: { radius: 'md', withBorder: true } },
        },
      }}
    >
      <Notifications position="top-right" limit={4} />
      <ModalsProvider>
        <OptionsApp />
      </ModalsProvider>
    </MantineProvider>
  </React.StrictMode>
);
