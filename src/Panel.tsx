// Offline Copies, a Safelight extension (GPL-3.0-or-later).
//
// The Offline Copies panel: how many photos have a copy and what the copies take,
// making them, and removing them.

import type { Copies } from "./copies";
import { api, React } from "./rt";
import { sizeText } from "./size";

export function CopiesPanel({ copies }: { copies: Copies }) {
  const { Button, List, ListRow, ProgressBar, Row, Section, Stack, Text } = api.ui;
  const { useCatalogStore, useProjectStore } = api.stores;
  const t = api.i18n.useT();
  const { list, run, only, note } = React.useSyncExternalStore(copies.subscribe, copies.state);
  const open = useProjectStore((s) => s.root !== null);
  const away = api.project.useFolderAway();
  const kept = api.project.useKeptOnThisComputer();
  const fromSource = api.library.useSources().some((source) => source.open);
  const photos = useCatalogStore((s) => s.photos);
  const selected = copies.lacking(api.catalog.useTargetPhotos().map((photo) => photo.id));
  const missing = copies.allLacking();

  const raws = photos.filter((photo) => !photo.copyOf && api.library.isRawName(photo.filename));
  const has = new Set(list?.ids ?? []);
  const copied = raws.filter((photo) => has.has(photo.id)).length;

  const whyNot = away ? t("The project's folder isn't there. Connect its drive to make copies.") : null;
  const makeTitle = (count: number) =>
    whyNot ??
    (count === 0
      ? t("Every RAW here has a copy.")
      : t("Keeps a small copy of {count} photos on this computer, about {size}. Develop uses it while the drive is unplugged.", {
          count,
          size: copies.estimate(count),
        }));

  return (
    <div style={{ padding: 12 }}>
      <Stack gap={12}>
        {open && (
          <Section
            title={t("This project")}
            right={
              <Button
                variant="ghost"
                size="sm"
                disabled={run !== null || !list || list.count === 0}
                onClick={() => void copies.removeAll()}
                title={t("Remove every offline copy of this project")}
              >
                {t("Remove all")}
              </Button>
            }
          >
            <Stack gap={8}>
              <List ariaLabel={t("Offline copies")}>
                <ListRow
                  label={t("With a copy")}
                  detail={t("{copied} of {total}", { copied, total: raws.length })}
                  selected={only}
                  disabled={copied === 0}
                  onClick={() => copies.setOnly(!only)}
                  title={only ? t("Show every photo") : t("Show only the photos that have a copy")}
                />
              </List>
              {list !== null && list.count > 0 && (
                <Text tone="secondary">{t("{size} on this computer", { size: sizeText(list.bytes) })}</Text>
              )}
              {run ? (
                <Stack gap={6}>
                  <ProgressBar value={run.total > 0 ? run.done / run.total : 0} label={t("Making copies")} />
                  <Row>
                    <Text tone="secondary">{t("{done} of {total}", { done: run.done, total: run.total })}</Text>
                    <Button size="sm" onClick={copies.stop} title={t("Stop after the photos being copied. The copies made so far are kept.")}>
                      {t("Stop")}
                    </Button>
                  </Row>
                </Stack>
              ) : (
                <Stack gap={6}>
                  <Button
                    size="sm"
                    full
                    disabled={away || selected.length === 0}
                    onClick={() => void copies.make(selected)}
                    title={makeTitle(selected.length)}
                  >
                    {t("Copy selected photos")}
                  </Button>
                  <Button
                    size="sm"
                    full
                    disabled={away || missing.length === 0}
                    onClick={() => void copies.make(missing)}
                    title={makeTitle(missing.length)}
                  >
                    {t("Copy all photos")}
                  </Button>
                </Stack>
              )}
              {note && <Text tone="secondary">{note}</Text>}
              {kept && !fromSource && (
                <Button
                  variant="ghost"
                  size="sm"
                  full
                  disabled={away || run !== null}
                  onClick={() => void api.project.moveCatalogueToFolder()}
                  title={
                    away
                      ? t("The project's folder isn't there. Connect its drive to move the catalogue back.")
                      : t("Keeps this project's ratings and edits in the folder with its photos again, with what you did here. The project then no longer opens without its drive, and its copies are removed.")
                  }
                >
                  {t("Move the catalogue back…")}
                </Button>
              )}
            </Stack>
          </Section>
        )}
        {list !== null && list.elsewhere.count > 0 && (
          <Section
            title={t("Other projects")}
            right={
              <Button
                variant="ghost"
                size="sm"
                disabled={run !== null}
                onClick={() => void copies.removeElsewhere()}
                title={t("Remove the offline copies of every project")}
              >
                {t("Remove everything")}
              </Button>
            }
          >
            <Text tone="secondary">
              {t("{count} copies, {size}", { count: list.elsewhere.count, size: sizeText(list.elsewhere.bytes) })}
            </Text>
          </Section>
        )}
      </Stack>
    </div>
  );
}
