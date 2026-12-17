import { supabase } from '@/lib/supabase';
import type {
  PlatformAccount,
  PlatformAccountFormData,
  PlatformAccountFilters,
} from '@/types/platformAccounts';
import { buildPlatformMetadata } from '@/types/platformAccounts';

export class PlatformAccountsService {
  /**
   * Lista todas as contas de plataforma da organização.
   * Uma platform_account pode existir sem nenhuma ad_account vinculada.
   */
  static async list(
    organizationId: string,
    filters?: PlatformAccountFilters
  ): Promise<PlatformAccount[]> {
    if (!organizationId) return [];

    let query = supabase
      .from('platform_accounts')
      .select('*')
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false });

    if (filters?.platform && filters.platform !== 'all') {
      query = query.eq('platform', filters.platform);
    }

    if (filters?.search && filters.search.trim() !== '') {
      const term = `%${filters.search.trim()}%`;
      query = query.or(`name.ilike.${term},holder_name.ilike.${term},nickname.ilike.${term}`);
    }

    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return ((data ?? []) as PlatformAccount[]).map((a) => ({
      ...a,
      email: a.platform_metadata?.email ?? null,
    }));
  }

  /**
   * Obtém a lista de IDs de dispositivos vinculados a uma conta.
   */
  static async getAccountDevices(
    organizationId: string,
    accountId: string
  ): Promise<string[]> {
    if (!organizationId || !accountId) return [];

    const { data, error } = await supabase
      .from('platform_account_devices')
      .select('device_id')
      .eq('organization_id', organizationId)
      .eq('platform_account_id', accountId);

    if (error) {
      console.error('Erro ao buscar dispositivos da conta:', error);
      return [];
    }
    return (data ?? []).map((r) => r.device_id);
  }

  /**
   * Obtém a lista de IDs de perfis de navegador (AdsPower) vinculados a uma conta.
   */
  static async getAccountBrowserProfiles(
    organizationId: string,
    accountId: string
  ): Promise<string[]> {
    if (!organizationId || !accountId) return [];

    const { data, error } = await supabase
      .from('browser_profiles')
      .select('id')
      .eq('organization_id', organizationId)
      .eq('platform_account_id', accountId);

    if (error) {
      console.error('Erro ao buscar perfis de navegador da conta:', error);
      return [];
    }

    return (data ?? []).map((r) => r.id);
  }

  /**
   * Obtém uma conta de plataforma por ID.
   */
  static async getById(
    organizationId: string,
    id: string
  ): Promise<PlatformAccount | null> {
    if (!organizationId || !id) return null;

    const { data, error } = await supabase
      .from('platform_accounts')
      .select('*')
      .eq('organization_id', organizationId)
      .eq('id', id)
      .maybeSingle();

    if (error) throw new Error(error.message);
    if (!data) return null;
    const acc = data as PlatformAccount;
    const deviceIds = await PlatformAccountsService.getAccountDevices(organizationId, id);
    const resolvedDeviceIds = deviceIds.length > 0
      ? deviceIds
      : (acc.device_id ? [acc.device_id] : []);

    return {
      ...acc,
      device_ids: resolvedDeviceIds,
      device_id: acc.device_id ?? resolvedDeviceIds[0] ?? null,
      email: acc.platform_metadata?.email ?? null,
    };
  }

  /**
   * Cria uma nova conta de plataforma.
   */
  static async create(
    organizationId: string,
    formData: PlatformAccountFormData,
    userId?: string | null
  ): Promise<PlatformAccount> {
    const platform_metadata = buildPlatformMetadata(formData);

    const initialDevices = formData.device_ids && formData.device_ids.length > 0
      ? formData.device_ids
      : (formData.device_id ? [formData.device_id] : []);

    const payload = {
      organization_id: organizationId,
      platform: formData.platform,
      country: formData.country,
      name: formData.name.trim(),
      holder_name: formData.holder_name.trim(),
      nickname: formData.nickname?.trim() || null,
      profile_photo_url: formData.profile_photo_url || null,
      bio: formData.bio?.trim() || null,
      niche: formData.niche,
      signup_method: formData.signup_method,
      phone: formData.phone?.trim() || null,
      birth_date: formData.birth_date || null,
      platform_metadata: platform_metadata ?? null,
      proxy_id: formData.proxy_id || null,
      device_id: initialDevices[0] || formData.device_id || null,
      group_name: formData.group_name?.trim() || null,
      meta_account_type: formData.platform === 'meta' ? (formData.meta_account_type || null) : null,
      created_by: userId || null,
    };

    const { data, error } = await supabase
      .from('platform_accounts')
      .insert(payload)
      .select('*')
      .single();

    if (error) throw new Error(error.message);
    const created = data as PlatformAccount;

    if (initialDevices.length > 0) {
      const rows = initialDevices.map((dId) => ({
        organization_id: organizationId,
        platform_account_id: created.id,
        device_id: dId,
      }));
      await supabase.from('platform_account_devices').insert(rows);
    }

    if (formData.browser_profile_ids && formData.browser_profile_ids.length > 0) {
      await supabase
        .from('browser_profiles')
        .update({ platform_account_id: created.id })
        .eq('organization_id', organizationId)
        .in('id', formData.browser_profile_ids);
    }

    return {
      ...created,
      device_ids: initialDevices,
      browser_profile_ids: formData.browser_profile_ids ?? [],
      email: created.platform_metadata?.email ?? null,
    };
  }

  /**
   * Atualiza uma conta de plataforma existente.
   */
  static async update(
    organizationId: string,
    id: string,
    formData: Partial<PlatformAccountFormData>
  ): Promise<PlatformAccount> {
    const updatePayload: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };

    if (formData.platform !== undefined) updatePayload.platform = formData.platform;
    if (formData.meta_account_type !== undefined) updatePayload.meta_account_type = formData.meta_account_type || null;
    if (formData.country !== undefined) updatePayload.country = formData.country;
    if (formData.name !== undefined) updatePayload.name = formData.name.trim();
    if (formData.holder_name !== undefined) updatePayload.holder_name = formData.holder_name.trim();
    if (formData.nickname !== undefined) updatePayload.nickname = formData.nickname?.trim() || null;
    if (formData.profile_photo_url !== undefined) updatePayload.profile_photo_url = formData.profile_photo_url || null;
    if (formData.bio !== undefined) updatePayload.bio = formData.bio?.trim() || null;
    if (formData.niche !== undefined) updatePayload.niche = formData.niche;
    if (formData.signup_method !== undefined) updatePayload.signup_method = formData.signup_method;
    if (formData.phone !== undefined) updatePayload.phone = formData.phone?.trim() || null;
    if (formData.birth_date !== undefined) updatePayload.birth_date = formData.birth_date || null;
    if (formData.proxy_id !== undefined) updatePayload.proxy_id = formData.proxy_id || null;
    if (formData.is_warming_up !== undefined) updatePayload.is_warming_up = formData.is_warming_up;
    if (formData.is_warmed_up !== undefined) updatePayload.is_warmed_up = formData.is_warmed_up;
    if (formData.warmup_name !== undefined) updatePayload.warmup_name = formData.warmup_name?.trim() || null;
    if (formData.warmup_bio !== undefined) updatePayload.warmup_bio = formData.warmup_bio?.trim() || null;
    if (formData.warmup_photo_url !== undefined) updatePayload.warmup_photo_url = formData.warmup_photo_url?.trim() || null;
    if (formData.warmup_goal_achieved !== undefined) updatePayload.warmup_goal_achieved = formData.warmup_goal_achieved;
    if (formData.warmup_goal !== undefined) updatePayload.warmup_goal = formData.warmup_goal?.trim() || null;
    if (formData.group_name !== undefined) updatePayload.group_name = formData.group_name?.trim() || null;
    if (formData.device_id !== undefined) updatePayload.device_id = formData.device_id || null;
    if (formData.device_ids !== undefined) {
      updatePayload.device_id = formData.device_ids[0] || null;
    }

    // Reconstruir platform_metadata se signup_method ou campos condicionais mudaram
    if (
      formData.signup_method !== undefined ||
      formData.email !== undefined ||
      formData.google_account_age_years !== undefined ||
      formData.google_ads_invested_brl !== undefined ||
      formData.google_ads_currency !== undefined
    ) {
      // Busca valores atuais para merge
      const current = await PlatformAccountsService.getById(organizationId, id);
      const merged: PlatformAccountFormData = {
        platform: (formData.platform ?? current?.platform ?? 'tiktok') as 'tiktok' | 'google' | 'meta',
        country: formData.country ?? (current?.country ?? 'BR'),
        name: formData.name ?? (current?.name ?? ''),
        holder_name: formData.holder_name ?? (current?.holder_name ?? ''),
        nickname: formData.nickname ?? (current?.nickname ?? ''),
        niche: formData.niche ?? (current?.niche ?? 'outro'),
        signup_method: formData.signup_method ?? (current?.signup_method ?? 'google'),
        email: formData.email ?? (current?.email ?? ''),
        meta_account_type: formData.meta_account_type ?? current?.meta_account_type ?? null,
        google_account_age_years: formData.google_account_age_years,
        google_ads_invested_brl: formData.google_ads_invested_brl,
        google_ads_currency: formData.google_ads_currency,
      };
      updatePayload.platform_metadata = buildPlatformMetadata(merged) ?? null;
    }

    const { data, error } = await supabase
      .from('platform_accounts')
      .update(updatePayload)
      .eq('organization_id', organizationId)
      .eq('id', id)
      .select('*')
      .single();

    if (error) throw new Error(error.message);
    const updated = data as PlatformAccount;

    if (formData.device_ids !== undefined) {
      await supabase
        .from('platform_account_devices')
        .delete()
        .eq('organization_id', organizationId)
        .eq('platform_account_id', id);

      if (formData.device_ids.length > 0) {
        const rows = formData.device_ids.map((devId) => ({
          organization_id: organizationId,
          platform_account_id: id,
          device_id: devId,
        }));
        await supabase.from('platform_account_devices').insert(rows);
      }
    }

    if (formData.browser_profile_ids !== undefined) {
      await supabase
        .from('browser_profiles')
        .update({ platform_account_id: null })
        .eq('organization_id', organizationId)
        .eq('platform_account_id', id);

      if (formData.browser_profile_ids.length > 0) {
        await supabase
          .from('browser_profiles')
          .update({ platform_account_id: id })
          .eq('organization_id', organizationId)
          .in('id', formData.browser_profile_ids);
      }
    }

    const updatedDevices = formData.device_ids !== undefined
      ? formData.device_ids
      : await PlatformAccountsService.getAccountDevices(organizationId, id);

    return {
      ...updated,
      device_ids: updatedDevices,
      email: updated.platform_metadata?.email ?? null,
    };
  }

  /**
   * Exclui uma conta de plataforma.
   * Desvincula preventivamente perfis de navegador associados (que são opcionais)
   * e bloqueia caso haja contas de anúncios ativas vinculadas (FK ON DELETE RESTRICT).
   */
  static async delete(organizationId: string, id: string): Promise<void> {
    // Verificação preventiva de contas de anúncios
    const { count, error: countError } = await supabase
      .from('ad_accounts')
      .select('id', { count: 'exact', head: true })
      .eq('organization_id', organizationId)
      .eq('platform_account_id', id);

    if (countError) throw new Error(countError.message);
    if (count && count > 0) {
      throw new Error(
        `Não é possível excluir esta conta pois ${count} conta(s) de anúncios estão vinculadas a ela. Desvincule-as primeiro.`
      );
    }

    // Desvincula preventivamente perfis de navegador (AdsPower)
    await supabase
      .from('browser_profiles')
      .update({ platform_account_id: null })
      .eq('organization_id', organizationId)
      .eq('platform_account_id', id);

    const { error } = await supabase
      .from('platform_accounts')
      .delete()
      .eq('organization_id', organizationId)
      .eq('id', id);

    if (error) {
      if (error.code === '23503') {
        throw new Error(
          'Não é possível excluir esta conta pois existem contas de anúncios associadas a ela. Desvincule-as primeiro.'
        );
      }
      throw new Error(error.message);
    }
  }

  /**
   * Retorna os nomes e IDs das contas de anúncios vinculadas a este perfil.
   */
  static async getLinkedAdAccounts(
    organizationId: string,
    platformAccountId: string
  ): Promise<Array<{ id: string; name: string }>> {
    const { data, error } = await supabase
      .from('ad_accounts')
      .select('id, name')
      .eq('organization_id', organizationId)
      .eq('platform_account_id', platformAccountId);

    if (error) throw new Error(error.message);
    return data || [];
  }

  /**
   * Desvincula todas as contas de anúncios e perfis de navegador e exclui a conta de plataforma em sequência.
   */
  static async deleteAndUnlink(
    organizationId: string,
    platformAccountId: string
  ): Promise<{ unlinkedCount: number }> {
    const { data: updated, error: unlinkErr } = await supabase
      .from('ad_accounts')
      .update({ platform_account_id: null })
      .eq('organization_id', organizationId)
      .eq('platform_account_id', platformAccountId)
      .select('id');

    if (unlinkErr) throw new Error(unlinkErr.message);

    // Desvincula perfis de navegador associados
    await supabase
      .from('browser_profiles')
      .update({ platform_account_id: null })
      .eq('organization_id', organizationId)
      .eq('platform_account_id', platformAccountId);

    const { error: delErr } = await supabase
      .from('platform_accounts')
      .delete()
      .eq('organization_id', organizationId)
      .eq('id', platformAccountId);

    if (delErr) throw new Error(delErr.message);

    return { unlinkedCount: updated?.length || 0 };
  }

  /**
   * Faz upload da foto de perfil no bucket 'avatars' (padrão do projeto).
   * Path: platform-accounts/{organizationId}/{platformAccountId}/photo.{ext}
   */
  static async uploadProfilePhoto(
    organizationId: string,
    platformAccountId: string,
    file: File
  ): Promise<string> {
    const ext = file.name.split('.').pop() ?? 'jpg';
    const path = `platform-accounts/${organizationId}/${platformAccountId}/photo.${ext}`;

    const { error: upErr } = await supabase.storage
      .from('avatars')
      .upload(path, file, { upsert: true });

    if (upErr) throw new Error(upErr.message);

    const { data } = supabase.storage.from('avatars').getPublicUrl(path);
    return `${data.publicUrl}?t=${Date.now()}`;
  }
}
