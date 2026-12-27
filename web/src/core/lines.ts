import type { Line } from './dialogue';

/** Karakterin bütün replikleri. Yeni replik eklemek için listeye satır eklemek yeterlidir. */
export const LINES: readonly Line[] = [
  { on: 'tokat', mood: 'kizgin', text: "Hey! O yanağımı daha yeni kremlemiştim!" },
  { on: 'tokat', mood: 'kizgin', text: "Bir dakika, diğer yanağım kıskandı şimdi!" },
  { on: 'tokat', mood: 'pisman', text: "Tamam, tamam! Özür dilerim!" },
  { on: 'tokat', mood: 'pisman', text: "Haklısın, bunu hak ettim galiba." },
  { on: 'tokat', mood: 'alayci', text: "Bu muydu? Sinek mi kondu?" },
  { on: 'tokat', mood: 'alayci', text: "Bileğini biraz daha çalıştır bence." },
  { on: 'tokat', mood: 'alayci', text: "Rüzgâr mı esti, bana mı öyle geldi?" },
  { on: 'tokat', mood: 'neseli', text: "Uykum açıldı, sağ ol!" },
  { on: 'yumruk', mood: 'kizgin', text: "Yıldızları görüyorum, hem de gündüz vakti!" },
  { on: 'yumruk', mood: 'kizgin', text: "Bunu anneme söyleyeceğim!" },
  { on: 'yumruk', mood: 'pisman', text: "Dur dur dur! Barış imzalayalım!" },
  { on: 'yumruk', mood: 'pisman', text: "Tamam, son çikolatanı ben yedim. İtiraf ediyorum!" },
  { on: 'yumruk', mood: 'alayci', text: "Bunu mu bütün hafta prova ettin?" },
  { on: 'yumruk', mood: 'alayci', text: "Eldivenlerin pamuktan mı?" },
  { on: 'yumruk', mood: 'alayci', text: "Bence biraz abartıyorsun!" },
  { on: 'yumruk', mood: 'neseli', text: "Vay be, kuşlar ne güzel ötüyor!" },
  { on: 'tekme', mood: 'kizgin', text: "Pantolonumu daha yeni ütülemiştim!" },
  { on: 'tekme', mood: 'kizgin', text: "Kırmızı kart! Hakem nerede?" },
  { on: 'tekme', mood: 'pisman', text: "Tamam, gidiyorum zaten! Özür dilerim!" },
  { on: 'tekme', mood: 'pisman', text: "Mesajına geç cevap verdim, kabul!" },
  { on: 'tekme', mood: 'alayci', text: "Bu şutla ancak halı sahada yedek kalırsın." },
  { on: 'tekme', mood: 'alayci', text: "Uçuş için teşekkürler, bagajım nerede?" },
  { on: 'tekme', mood: 'alayci', text: "Milli takım seni arıyor mu? Aramasın." },
  { on: 'tekme', mood: 'neseli', text: "Hop! Bir daha uçur!" },
  { on: 'kirbac', mood: 'kizgin', text: "Ben sirk aslanı mıyım?" },
  { on: 'kirbac', mood: 'kizgin', text: "Sakin ol kovboy!" },
  { on: 'kirbac', mood: 'pisman', text: "Tamam! Bulaşıkları ben yıkarım!" },
  { on: 'kirbac', mood: 'pisman', text: "Söz, bir daha sesli mesaj atmayacağım!" },
  { on: 'kirbac', mood: 'pisman', text: "Özür dilerim, hem de üç dilde!" },
  { on: 'kirbac', mood: 'alayci', text: "Şapkan da var mı, yoksa sadece ip mi?" },
  { on: 'kirbac', mood: 'alayci', text: "Iskaladın! Galiba. Bir bakayım... yok, tutturmuşsun." },
  { on: 'kirbac', mood: 'neseli', text: "Bak, dans etmeyi öğrendim!" },
  { on: 'gidiklama', mood: 'kizgin', text: "Hahaha, dur! Ciddi bir insanım ben!" },
  { on: 'gidiklama', mood: 'pisman', text: "Hahaha, tamam, ne istersen yaparım!" },
  { on: 'gidiklama', mood: 'alayci', text: "Hile bu! Hahaha, hile!" },
  { on: 'gidiklama', mood: 'alayci', text: "Parmakların tokadından daha tehlikeli!" },
  { on: 'gidiklama', mood: 'neseli', text: "Hahaha, dur, karnım ağrıdı!" },
  { on: 'gidiklama', mood: 'neseli', text: "Hihihi, orası olmaz, orası olmaz!" },
  { on: 'gidiklama', mood: 'neseli', text: "Nefes... hahaha... alamıyorum!" },
  { on: 'gidiklama', mood: 'neseli', text: "Tamam, kazandın! Hahaha!" },
  { on: 'boyun', mood: 'kizgin', text: "Boynum yasak bölge, tabela astım!" },
  { on: 'boyun', mood: 'pisman', text: "Hihi, tamam, küslüğü bitirelim!" },
  { on: 'boyun', mood: 'alayci', text: "Boynumu bulamazsın ki, kapattım!" },
  { on: 'boyun', mood: 'alayci', text: "Bu bir saldırı mı, masaj mı?" },
  { on: 'boyun', mood: 'neseli', text: "Hihihi, kaplumbağa oldum!" },
  { on: 'boyun', mood: 'neseli', text: "Ay ay ay, orası çok fena!" },
  { on: 'boyun', mood: 'neseli', text: "Kih kih, tüylerim diken diken!" },
  { on: 'boyun', mood: 'neseli', text: "Hihi, boynum yok artık, bitti!" },
  { on: 'opme', mood: 'kizgin', text: "Önce kızıp sonra öpmek mi? Kafam karıştı!" },
  { on: 'opme', mood: 'pisman', text: "Beni affettin mi yani? Duygulandım..." },
  { on: 'opme', mood: 'pisman', text: "Bundan sonra uslu duracağım, söz." },
  { on: 'opme', mood: 'alayci', text: "Az önce kızgın değil miydin sen?" },
  { on: 'opme', mood: 'alayci', text: "Dur, yanağımı silmeyeyim, hatıra kalsın." },
  { on: 'opme', mood: 'neseli', text: "Aaa, utandım şimdi!" },
  { on: 'opme', mood: 'neseli', text: "Yanaklarım domates oldu!" },
  { on: 'opme', mood: 'neseli', text: "Bak, böyle anlaşırız işte!" },
  { on: 'sarilma', mood: 'kizgin', text: "Hâlâ biraz kırgınım ama... devam et." },
  { on: 'sarilma', mood: 'pisman', text: "Ben de seni üzdüm, özür dilerim." },
  { on: 'sarilma', mood: 'pisman', text: "Galiba buna benim de ihtiyacım varmış." },
  { on: 'sarilma', mood: 'alayci', text: "Kaburgalarım selam söylüyor!" },
  { on: 'sarilma', mood: 'alayci', text: "Bırakma, faturaları konuşmaya başlarsın." },
  { on: 'sarilma', mood: 'neseli', text: "Ohh, dünya varmış!" },
  { on: 'sarilma', mood: 'neseli', text: "İşte bu! Stresim uçtu gitti!" },
  { on: 'sarilma', mood: 'neseli', text: "Beş dakika daha böyle kalalım mı?" },
  { on: 'genel', mood: 'alayci', text: "Başka yapabileceğin bir şey yok mu?" },
  { on: 'genel', mood: 'alayci', text: "Hâlâ sakinleşemedin mi?" },
  { on: 'genel', mood: 'alayci', text: "Ben olsam kendime bu kadar kızmazdım!" },
  { on: 'genel', mood: 'alayci', text: "Çay koyayım mı, uzun sürecek gibi." },
  { on: 'genel', mood: 'alayci', text: "Bunu yapınca trafik açılıyor mu bari?" },
  { on: 'genel', mood: 'alayci', text: "Derin nefes al... Ben de alayım, lazım olacak." },
  { on: 'genel', mood: 'alayci', text: "Bugün de formundasın!" },
  { on: 'genel', mood: 'alayci', text: "Patronun mu kızdırdı, ben mi? Karıştırma!" },
  { on: 'genel', mood: 'alayci', text: "İstersen sıra numarası al." },
  { on: 'genel', mood: 'alayci', text: "Skor tabelası tutuyor musun?" },
  { on: 'genel', mood: 'alayci', text: "Bu enerjiyle ev taşınır." },
  { on: 'genel', mood: 'alayci', text: "Parmağın yorulmadı mı daha?" },
  { on: 'genel', mood: 'kizgin', text: "Şimdi ben de sinirlendim ama!" },
  { on: 'genel', mood: 'kizgin', text: "Bak kaşlarımı çattım, gördün mü?" },
  { on: 'genel', mood: 'kizgin', text: "Bunu günlüğüme yazacağım!" },
  { on: 'genel', mood: 'kizgin', text: "Ayıp ama, komşular bakıyor!" },
  { on: 'genel', mood: 'kizgin', text: "Mola! Mola istiyorum!" },
  { on: 'genel', mood: 'kizgin', text: "Bir daha yaparsan... bir daha yapmış olursun!" },
  { on: 'genel', mood: 'kizgin', text: "Avukatım bir muz. Ama iyi bir muz!" },
  { on: 'genel', mood: 'kizgin', text: "Sabrım taştı, paspas getirin!" },
  { on: 'genel', mood: 'pisman', text: "Tamam, konuşalım. Ben hatalıydım." },
  { on: 'genel', mood: 'pisman', text: "Keşke o lafı hiç etmeseydim." },
  { on: 'genel', mood: 'pisman', text: "Özür çiçeği göndersem kabul eder misin?" },
  { on: 'genel', mood: 'pisman', text: "Bir daha olmaz. Yani umarım." },
  { on: 'genel', mood: 'pisman', text: "Vicdanım sızladı şu an." },
  { on: 'genel', mood: 'pisman', text: "Sana bir kahve borcum var." },
  { on: 'genel', mood: 'pisman', text: "Haklısın. Bunu kolay kolay söylemem, kaydet." },
  { on: 'genel', mood: 'pisman', text: "Kendimi düzelteceğim, pazartesi başlıyorum." },
  { on: 'genel', mood: 'neseli', text: "Vallahi keyfim yerine geldi!" },
  { on: 'genel', mood: 'neseli', text: "Seninle kavga bile eğlenceli!" },
  { on: 'genel', mood: 'neseli', text: "Gülünce ne güzel oluyormuş her şey!" },
  { on: 'genel', mood: 'neseli', text: "Bugün güzel bir gün, hissediyorum!" },
  { on: 'genel', mood: 'neseli', text: "Hadi bir de birlikte derin nefes alalım!" },
  { on: 'genel', mood: 'neseli', text: "Barıştık mı? Barıştık bence!" },
  { on: 'genel', mood: 'neseli', text: "Omuzların gevşedi, fark ettin mi?" },
  { on: 'genel', mood: 'neseli', text: "Biz iyi ekibiz aslında!" },
  { on: 'sopa', mood: 'kizgin', text: "Ben top değilim, sayı vuruşu da değil!" },
  { on: 'sopa', mood: 'kizgin', text: "Kafamda kuş sesleri var, hem de stereo!" },
  { on: 'sopa', mood: 'pisman', text: "Tamam! Wi-Fi şifresini söylüyorum!" },
  { on: 'sopa', mood: 'pisman', text: "Beyaz bayrak! Beyaz bayrak nerede?" },
  { on: 'sopa', mood: 'alayci', text: "Beyzbol mu? Biz burada futbol severiz." },
  { on: 'sopa', mood: 'alayci', text: "Iskalasan daha çok gülerdik." },
  { on: 'sopa', mood: 'alayci', text: "Tok ses geldi, demek ki içi dolu!" },
  { on: 'sopa', mood: 'neseli', text: "Sayı! Tribünler ayakta!" },
  { on: 'terlik', mood: 'kizgin', text: "Terlik mi? Çocukluğum gözümün önünden geçti!" },
  { on: 'terlik', mood: 'pisman', text: "Tamam anne! Yani... pardon, kimsin sen?" },
  { on: 'terlik', mood: 'pisman', text: "Odamı topluyorum, söz!" },
  { on: 'terlik', mood: 'pisman', text: "Terliği indir, konuşabiliriz!" },
  { on: 'terlik', mood: 'alayci', text: "Sağ teki bu, sol teki nerede?" },
  { on: 'terlik', mood: 'alayci', text: "Kırk iki numara, izinden anladım." },
  { on: 'terlik', mood: 'neseli', text: "Nostalji yaptım, gözlerim doldu!" },
  { on: 'terlik', mood: 'neseli', text: "Bu terlik uçuyor, ehliyeti var mı?" },
];

/** Sakinlik göstergesi dolunca söylenenler. */
export const CALM_LINES: readonly string[] = [
  "Oh be! Rahatladın, ben de rahatladım!",
  "İşte bu! Omuzlar indi, yüz güldü!",
  "Tebrikler, resmen huzur doldun!",
  "Barış ilan edildi! Çaylar benden!",
];

/** Boşluğa dokununca söylenenler. */
export const MISS_LINES: readonly string[] = ["Iskaladın! Ben buradayım!", "Havayı dövdün, tebrikler!", "Gözlüğünü mü unuttun?", "Biraz sola... yok, sağa!"];

/** Yüz dışına vurulunca, o bölgeye özel söylenenler. */
export const ZONE_LINES: Record<'govde' | 'kol' | 'bacak', readonly string[]> = {
  govde: ["Of, öğle yemeğim yer değiştirdi!", "Göbeğim titreşime geçti!", "Nefesim kaçtı, gören var mı?", "Karnımda kelebek vardı, hepsi uçtu!"],
  kol: ["Kolum! Daha kumanda tutacaktım!", "O kolla sana el sallayacaktım!", "Kolumun garantisi bitmişti zaten.", "Tamam, bilek güreşini sen kazandın!"],
  bacak: ["Dizim! Halı sahaya çıkacaktım!", "Bacağım istifasını verdi!", "Tek ayak üstünde bekleyemem ki!", "Şimdi asansöre mahkûmum!"],
};

/** Bayılıp ayılınca söylenenler. */
export const WAKE_LINES: readonly string[] = ["Neredeyim ben? Hangi yıldayız?", "Beş dakika daha anne...", "Tam tatildeydim, niye uyandırdın?", "Kaç parmak? Önce parmak ne demek?", "Kuşlar gitti mi? Güzel ötüyorlardı."];

/** Vurulunca dans edip dalga geçerken söylenenler. */
export const TAUNT_LINES: readonly string[] = [
  "Acımadı ki, acımadı ki!", "Bu muydu? Sinek kondu sandım!", "Vur vur, ben dansıma bakarım!", "Müzik benden, tokat senden!",
  "Masaj için teşekkürler!", "Kolun yorulmasın, ben buradayım!", "Bak, keyfim yerinde!", "Bununla mı rahatlayacaksın?",
];

/** Üstü yırtılınca: önce öfke, sonra üzüntü. */
export const RIP_LINES: { ofke: readonly string[]; alt: readonly string[]; uzuntu: readonly string[] } = {
  ofke: ["Üstümü yırttın! Sen aklını mı kaçırdın?", "Bunu daha yeni almıştım!", "Vur dedik, yırt demedik!", "Bunun taksidi bitmedi daha!"],
  alt: ["Altım! Altım gitti, dur!", "Yırtık moda dedik, bu kadar da değil!", "Donumu gördüler, rezil oldum!", "Bu halde sokağa nasıl çıkacağım!"],
  uzuntu: ["Annem almıştı bunu bana...", "En sevdiğim giysimdi o benim...", "Şimdi ne giyeceğim ben...", "Bunun dikişi bile tutmaz artık..."],
};

/** Vuruştan kaçınca söylenenler. */
export const DODGE_LINES: readonly string[] = ["Iska! Bir daha dene bakalım!", "Yavaşsın, yavaş!", "Buradaydım, şimdi yokum!", "Ooo, rüzgârı güzel geldi!", "Matrix'i üç kere izledim ben!"];
export const SPIT_LINES: readonly string[] = ["Al sana! Ekranını sil şimdi!", "Tüh sana! Oh, içim soğudu!", "Çirkefsem çirkefim, var mı?"];
export const GAS_LINES: readonly string[] = ["Al, bu da benden hediye!", "Pardon, sana cevabım buydu!", "Camı aç istersen!"];

/** Çok vurulunca yalvarırken söylenenler. */
export const BEG_LINES: readonly string[] = [
  "Yeter artık, ne olur vurma!", "Dizlerimin üstündeyim, daha ne yapayım!", "Tamam, sen kazandın! Pes ediyorum!", "Çirkeflik yapmayacağım, söz!",
  "Özür dilerim, bin kere özür dilerim!", "Yalvarırım biraz mola ver!", "Ne istersen yaparım, yeter ki dur!", "Bulaşıkları bir ay ben yıkarım, vurma!",
];
