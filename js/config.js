/*
 * Poslužitelj za račune igrača (Supabase).
 * Ključ je javni ("publishable") i smije biti u pregledniku: baza dopušta samo
 * funkcije gds_* (prijava, registracija, spremanje igara), a tablice su zatvorene.
 * Ostavi url prazan da igra radi samo s profilima u pregledniku.
 */
window.GDS_CONFIG = {
  url: 'https://bgjqimcadmojgqpadyrg.supabase.co',
  key: 'sb_publishable_m-VGdChFF7G70aDc7pwODA_UcrqlHCN'
};
