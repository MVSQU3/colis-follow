import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { ActivityIndicator, Icon, TouchableRipple } from 'react-native-paper';

import { KitIconButton } from '../../mobile/KitIconButton';
import { useReducedMotion } from '../../mobile/useReducedMotion';
import {
  font,
  mix,
  radius,
  space,
  toneColor,
  toneLight,
  toneText,
  useKitTheme,
  withAlpha,
  type KitTone,
} from '../../theme';

/** Icône par défaut d'une teinte (`toneIcon` Flutter). */
export function toneIcon(t: KitTone): string {
  switch (t) {
    case 'success':
      return 'mi:check-circle';
    case 'warning':
      return 'mi:warning-amber';
    case 'error':
      return 'mi:error';
    case 'info':
      return 'mi:info';
    default:
      return 'mi:notifications';
  }
}

/** Alerte en ligne : fond léger, bordure gauche teintée, action, fermeture (`KitAlert` Flutter). */
export function KitAlert({
  tone,
  text,
  title,
  icon,
  onClose,
  action,
  onAction,
  compact = false,
  filled = false,
}: {
  tone: KitTone;
  text: string;
  title?: string;
  icon?: string;
  onClose?: () => void;
  action?: string;
  onAction?: () => void;
  compact?: boolean;
  filled?: boolean;
}) {
  const { kit } = useKitTheme();
  const col = toneColor(tone, kit);
  const fg = filled ? kit.onTone : toneText(tone, kit);
  return (
    <View
      accessibilityRole="alert"
      style={[
        styles.alert,
        {
          backgroundColor: filled ? col : toneLight(tone, kit),
          borderLeftColor: col,
          paddingLeft: compact ? space.s3 : space.s4,
          paddingVertical: compact ? space.s2 : space.s3,
          paddingRight: onClose ? space.s1 : space.s4,
          alignItems: compact ? 'center' : 'flex-start',
        },
      ]}
    >
      <Icon
        source={icon ?? toneIcon(tone)}
        size={compact ? 18 : 22}
        color={filled ? kit.onTone : col}
      />
      <View style={styles.fill}>
        {title && !compact ? <Text style={[styles.alertTitle, { color: fg }]}>{title}</Text> : null}
        <Text style={[styles.alertText, { color: filled ? kit.onTone : kit.textPrimary }]}>
          {compact && title ? `${title} — ${text}` : text}
        </Text>
        {action && !compact ? (
          <Text
            onPress={onAction}
            accessibilityRole="link"
            suppressHighlighting
            style={[styles.alertAction, { color: fg, textDecorationColor: fg }]}
          >
            {action}
          </Text>
        ) : null}
      </View>
      {onClose ? (
        <KitIconButton
          icon="mi:close"
          size={18}
          accessibilityLabel="Fermer l’alerte"
          iconColor={filled ? kit.onTone : kit.textSecondary}
          onPress={onClose}
        />
      ) : null}
    </View>
  );
}

/** Bannière globale (`<app-banner>`) : maintenance, incident, abonnement, nouveauté (`GlobalBanner` Flutter). */
export function GlobalBanner({
  tone,
  title,
  text,
  icon,
  action,
  onAction,
  onClose,
}: {
  tone: KitTone;
  title: string;
  text?: string;
  icon?: string;
  action?: string;
  onAction?: () => void;
  onClose?: () => void;
}) {
  const { kit } = useKitTheme();
  const col = toneColor(tone, kit);
  const light = toneLight(tone, kit);
  const alpha = light.length === 9 ? parseInt(light.slice(7), 16) / 255 : 1;
  return (
    <View
      accessibilityRole="alert"
      style={[
        styles.banner,
        { backgroundColor: mix(light, kit.card, alpha), borderBottomColor: withAlpha(col, 0.35) },
      ]}
    >
      <Icon source={icon ?? toneIcon(tone)} size={20} color={col} />
      <Text style={[styles.bannerText, { color: kit.textPrimary }]}>
        <Text style={font('700', 12.5)}>{title}</Text>
        {text ? ` · ${text}` : ''}
      </Text>
      {action ? (
        <TouchableRipple
          onPress={onAction}
          borderless
          accessibilityRole="button"
          style={styles.bannerAction}
        >
          <Text style={[font('600', 14), { color: toneText(tone, kit) }]}>{action}</Text>
        </TouchableRipple>
      ) : null}
      {onClose ? (
        <KitIconButton
          icon="mi:close"
          size={18}
          accessibilityLabel="Fermer la bannière"
          iconColor={kit.textSecondary}
          onPress={onClose}
        />
      ) : null}
    </View>
  );
}

/** Page de résultat (`<app-result>`) : disque qui rebondit, titre, sous-titre, complément, actions (`ResultView`). */
export function ResultView({
  tone,
  title,
  subtitle,
  icon,
  actions,
  extra,
}: {
  tone: KitTone;
  title: string;
  subtitle?: string;
  icon?: string;
  actions?: ReactNode;
  extra?: ReactNode;
}) {
  const { kit } = useKitTheme();
  const reduced = useReducedMotion();
  const [scale] = useState(() => new Animated.Value(reduced ? 1 : 0.6));
  useEffect(() => {
    if (reduced) {
      scale.setValue(1);
      return;
    }
    Animated.spring(scale, { toValue: 1, friction: 4, tension: 80, useNativeDriver: true }).start();
  }, [scale, reduced]);
  return (
    <View style={styles.result} accessibilityLiveRegion="polite">
      <Animated.View
        style={[
          styles.resultDisc,
          { backgroundColor: toneLight(tone, kit), transform: [{ scale }] },
        ]}
      >
        <Icon source={icon ?? toneIcon(tone)} size={44} color={toneColor(tone, kit)} />
      </Animated.View>
      <Text accessibilityRole="header" style={[styles.resultTitle, { color: kit.textPrimary }]}>
        {title}
      </Text>
      {subtitle ? (
        <Text style={[styles.resultSubtitle, { color: kit.textSecondary }]}>{subtitle}</Text>
      ) : null}
      {extra ? <View style={styles.resultExtra}>{extra}</View> : null}
      {actions ? <View style={styles.resultActions}>{actions}</View> : null}
    </View>
  );
}

/** Bloc de chargement plein cadre (`<app-overlay-spiner>`, `OverlaySpinner` Flutter). */
export function OverlaySpinner({
  message = 'Chargement…',
  absolute = false,
}: {
  message?: string;
  absolute?: boolean;
}) {
  const { kit } = useKitTheme();
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={message}
      accessibilityLiveRegion="polite"
      style={[
        styles.overlay,
        absolute && StyleSheet.absoluteFill,
        { backgroundColor: withAlpha(kit.bg, 0.72) },
      ]}
    >
      <ActivityIndicator size={36} color={kit.primary} />
      <Text style={[font('500', 14), { color: kit.textSecondary }]}>{message}</Text>
    </View>
  );
}

/** Barre de progression indéterminée (`LinearProgressIndicator()` Flutter) : un segment glisse en boucle. */
export function IndeterminateBar({
  height = 4,
  accessibilityLabel = 'Chargement',
}: {
  height?: number;
  accessibilityLabel?: string;
}) {
  const { kit, roles } = useKitTheme();
  const reduced = useReducedMotion();
  const [w, setW] = useState(0);
  const [p] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (reduced || !w) return;
    const loop = Animated.loop(
      Animated.timing(p, {
        toValue: 1,
        duration: 1500,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [p, reduced, w]);
  const translateX = p.interpolate({ inputRange: [0, 1], outputRange: [-w * 0.4, w] });
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      onLayout={(e) => setW(e.nativeEvent.layout.width)}
      style={[styles.track, { height, backgroundColor: roles.secondaryContainer }]}
    >
      <Animated.View
        style={[
          styles.segment,
          {
            width: reduced ? '40%' : w * 0.4,
            backgroundColor: kit.primary,
            transform: [{ translateX }],
          },
        ]}
      />
    </View>
  );
}

/** Infobulle (`Tooltip` Flutter) : appui long (ou toucher), bulle inverse-surface, masquée après 1,5 s. */
export function KitTooltip({
  message,
  children,
  trigger = 'longPress',
}: {
  message: ReactNode;
  children: ReactNode;
  trigger?: 'longPress' | 'tap';
}) {
  const { roles } = useKitTheme();
  const [open, setOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const show = () => {
    setOpen(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setOpen(false), 1500);
  };
  const label = typeof message === 'string' ? message : undefined;
  return (
    <View style={styles.tipHost}>
      {open ? (
        <View pointerEvents="none" style={[styles.tip, { backgroundColor: roles.inverseSurface }]}>
          {typeof message === 'string' ? (
            <Text style={[font('400', 12), { color: roles.inverseOnSurface }]}>{message}</Text>
          ) : (
            message
          )}
        </View>
      ) : null}
      <TouchableRipple
        borderless
        onPress={trigger === 'tap' ? show : undefined}
        onLongPress={show}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint={
          trigger === 'tap' ? 'Touchez pour afficher l’aide' : 'Appui long pour afficher l’aide'
        }
        style={styles.tipTarget}
      >
        <View>{children}</View>
      </TouchableRipple>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center' },
  alert: { flexDirection: 'row', gap: 10, borderRadius: radius.md, borderLeftWidth: 4 },
  alertTitle: { ...font('700', 14), marginBottom: 2 },
  alertText: { ...font('400', 13), lineHeight: 18.85 },
  alertAction: {
    ...font('700', 13),
    marginTop: 6,
    textDecorationLine: 'underline',
    alignSelf: 'flex-start',
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderBottomWidth: 1,
    paddingLeft: space.s4,
    paddingRight: space.s1,
    paddingVertical: space.s1,
    minHeight: 48,
  },
  bannerText: { ...font('400', 12.5), lineHeight: 17.5, flex: 1 },
  bannerAction: {
    paddingHorizontal: space.s3,
    minHeight: 40,
    justifyContent: 'center',
    borderRadius: 20,
  },
  result: { alignItems: 'center', paddingVertical: space.s6, paddingHorizontal: space.s3 },
  resultDisc: {
    width: 84,
    height: 84,
    borderRadius: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resultTitle: { ...font('700', 22, 'heading'), textAlign: 'center', marginTop: 18 },
  resultSubtitle: { ...font('400', 14), lineHeight: 21, textAlign: 'center', marginTop: 6 },
  resultExtra: { marginTop: space.s4, alignSelf: 'stretch' },
  resultActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 10,
    marginTop: space.s5,
  },
  overlay: { alignItems: 'center', justifyContent: 'center', gap: 12, flex: 1 },
  track: { borderRadius: 999, overflow: 'hidden' },
  segment: { height: '100%', borderRadius: 999 },
  tipHost: { alignItems: 'center' },
  tip: {
    position: 'absolute',
    bottom: '100%',
    marginBottom: 6,
    borderRadius: radius.sm,
    paddingHorizontal: space.s2,
    paddingVertical: 6,
    zIndex: 10,
    minWidth: 120,
  },
  tipTarget: { borderRadius: 999, padding: space.s1 },
});
