/* EazZy Apps core client: API, i18n, theme, UI helpers */
import PNotify from "../assets/vendor/pnotify/PNotify.js";
import "../assets/vendor/pnotify/PNotifyButtons.js";

PNotify.defaults.delay = 4200;
PNotify.defaults.width = "min(380px, calc(100vw - 2rem))";
PNotify.defaults.stack = {
  dir1: "up",
  dir2: "left",
  firstpos1: 24,
  firstpos2: 24,
  spacing1: 10,
  spacing2: 10,
  push: "top",
};
PNotify.defaults.modules = {
  Buttons: {
    closer: true,
    closerHover: false,
    sticker: false,
    labels: { close: "Tutup", stick: "Tahan", unstick: "Lanjutkan" },
  },
};
function resolveInitialLang() {
  try {
    const queryLang = new URLSearchParams(window.location.search).get("lang");
    if (queryLang === "en" || queryLang === "id") {
      localStorage.setItem("eaz-lang", queryLang);
      return queryLang;
    }
  } catch {}
  try {
    return localStorage.getItem("eaz-lang") === "en" ? "en" : "id";
  } catch {
    return "id";
  }
}

export const state = {
  user: null,
  store: null,
  lang: resolveInitialLang(),
  route: null,
  cleanup: [],
  notificationSettings: null,
  notificationCapabilities: null,
  activeChatId: null,
};

const activeMasonry = new Set();

const EN = {
  "Hanya pemilik toko yang dapat mengubah pengaturan metode pembayaran, FAQ, dan kebijakan transaksi.": "Only the store owner can change payment methods, FAQ, and transaction policies.",
  "Catatan aktivitas perubahan metode pembayaran, FAQ, dan kebijakan transaksi toko.": "Activity log of changes to store payment methods, FAQ, and transaction policies.",
  "Detail Pembayaran": "Payment Details",
  "Contoh: Transfer BCA": "Example: BCA Transfer",
  "Contoh: Transfer sesuai total pesanan lalu unggah bukti pembayaran.": "Example: Transfer the order total then upload payment proof.",
  "Gagal memuat metode pembayaran": "Failed to load payment methods",
  "Gagal memuat FAQ": "Failed to load FAQ",
  "Gagal memuat riwayat perubahan": "Failed to load change history",
  "Tanpa metode pembayaran": "No payment method",
  "metode": "methods",
  "FAQ": "FAQ",
  "aktivitas": "activity",
  "Waktu": "Time",
  "Aktivitas": "Activity",
  "Kelola profil toko, tampilan landing page, metode pembayaran, FAQ, dan kebijakan transaksi.": "Manage store profile, landing page, payment methods, FAQ, and transaction policies.",
  "Metode pembayaran ditambahkan": "Payment method added",
  "Transfer Bank": "Bank Transfer",
  "QRIS": "QRIS",
  "Dompet Digital": "E-Wallet",
  "Bayar di Tempat (COD)": "Cash on Delivery (COD)",
  "Lainnya": "Other",
  "Metode Pembayaran": "Payment Methods",
  "Metode pembayaran": "Payment method",
  "Tambah Metode": "Add Method",
  "Edit Metode": "Edit Method",
  "Jenis Metode": "Method Type",
  "Nama Metode": "Method Name",
  "Atas Nama": "Account Name",
  "Nomor Rekening / Akun": "Account / Number",
  "Instruksi Pembayaran": "Payment Instructions",
  "Kode QR Pembayaran": "Payment QR Code",
  "Gambar QRIS": "QRIS Image",
  "Urutan": "Order",
  "Aktif": "Active",
  "Nonaktif": "Inactive",
  "Semua Status": "All Status",
  "Semua Jenis": "All Types",
  "Urutkan": "Sort",
  "Urutan Tampil": "Display Order",
  "Terlama": "Oldest",
  "Terbaru": "Newest",
  "Nama A-Z": "Name A-Z",
  "Metode pembayaran berhasil ditambahkan": "Payment method added successfully",
  "Metode pembayaran berhasil diperbarui": "Payment method updated successfully",
  "Metode pembayaran dihapus": "Payment method deleted",
  "Hapus Metode Pembayaran?": "Delete Payment Method?",
  "Metode ini tidak akan tersedia lagi saat checkout. Pesanan lama tetap menyimpan instruksi pembayaran sebelumnya.": "This method will no longer be available at checkout. Existing orders keep their previous payment instructions.",
  "Nama metode minimal 2 karakter": "Method name must be at least 2 characters",
  "Pilih jenis metode pembayaran": "Select a payment method type",
  "FAQ Toko": "Store FAQ",
  "Tambah FAQ": "Add FAQ",
  "Edit FAQ": "Edit FAQ",
  "Pertanyaan": "Question",
  "Jawaban": "Answer",
  "Pertanyaan minimal 3 karakter": "Question must be at least 3 characters",
  "Jawaban wajib diisi": "Answer is required",
  "FAQ berhasil ditambahkan": "FAQ added successfully",
  "FAQ berhasil diperbarui": "FAQ updated successfully",
  "FAQ dihapus": "FAQ deleted",
  "Hapus FAQ?": "Delete FAQ?",
  "Pertanyaan ini akan dihapus dari halaman toko publik.": "This question will be removed from the public store page.",
  "Kebijakan Transaksi": "Transaction Policies",
  "Kebijakan Pengiriman": "Shipping Policy",
  "Retur & Pengembalian Dana": "Returns & Refunds",
  "Garansi": "Warranty",
  "Pembatalan Pesanan": "Order Cancellation",
  "Jam Layanan & Kontak": "Service Hours & Contact",
  "Kebijakan transaksi berhasil disimpan": "Transaction policies saved",
  "Kebijakan Toko": "Store Policies",
  "Kebijakan pengiriman, retur, garansi, pembatalan, dan jam layanan yang Anda isi akan tampil di halaman toko, checkout, dan dokumen pesanan.": "The shipping, return, warranty, cancellation, and service hour policies you enter will appear on the store page, checkout, and order documents.",
  "Riwayat Perubahan": "Change History",
  "Audit Aktivitas Toko": "Store Activity Log",
  "Belum ada riwayat perubahan": "No change history yet",
  "Catatan Platform": "Platform Notice",
  "EazZy Apps hanya menyediakan halaman toko online dan pencatatan pesanan. EazZy Apps bukan pihak dalam transaksi, tidak menampung dana, dan tidak mengambil potongan transaksi. Pembayaran dilakukan langsung oleh pembeli kepada toko melalui metode pembayaran yang dikelola pemilik toko.": "EazZy Apps only provides the online store page and order recording. EazZy Apps is not a party to the transaction, does not hold funds, and does not take any transaction cut. Payment is made directly by the buyer to the store using payment methods managed by the store owner.",
  "Pembayaran Langsung ke Toko": "Direct Payment to Store",
  "Pembeli membayar langsung kepada penjual melalui metode pembayaran toko. EazZy Apps tidak menampung dana dan bukan pihak dalam transaksi.": "Buyers pay the seller directly through the store's payment methods. EazZy Apps does not hold funds and is not a party to the transaction.",
  "Pilih Metode Pembayaran": "Select Payment Method",
  "Metode Pembayaran Wajib Dipilih": "Payment Method Required",
  "Pilih salah satu metode pembayaran yang tersedia.": "Select one of the available payment methods.",
  "Pembayaran langsung ke penjual": "Direct payment to seller",
  "Penjual belum menambahkan metode pembayaran. Silakan hubungi penjual untuk informasi pembayaran.": "The seller has not added payment methods yet. Please contact the seller for payment information.",
  "Pembayaran dikonfirmasi oleh penjual setelah pesanan dibuat.": "Payment is confirmed by the seller after the order is created.",
  "Belum ada metode pembayaran": "No payment methods yet",
  "Tambahkan metode pembayaran agar pembeli dapat memilih cara membayar langsung kepada toko Anda.": "Add payment methods so buyers can choose how to pay your store directly.",
  "Belum ada FAQ": "No FAQ yet",
  "Tambahkan pertanyaan umum agar pembeli lebih mudah memahami layanan toko Anda.": "Add common questions so buyers better understand your store.",
  "Cari metode pembayaran...": "Search payment methods...",
  "Cari FAQ...": "Search FAQ...",
  "Bukti Pembayaran": "Payment Proof",
  "Unggah Bukti Pembayaran": "Upload Payment Proof",
  "Bukti pembayaran berhasil diunggah. Penjual akan memeriksa dan mengonfirmasi pembayaran Anda.": "Payment proof uploaded successfully. The seller will verify and confirm your payment.",
  "Nomor telepon atau email pemesan": "Buyer phone number or email",
  "Masukkan nomor telepon atau email pemesan": "Enter the order phone number or email",
  "Nomor telepon atau email tidak sesuai dengan data pesanan": "Phone number or email does not match the order details",
  "Nomor telepon atau email harus sesuai dengan data pesanan.": "Phone number or email must match the order details.",
  "Konfirmasi Pembayaran": "Confirm Payment",
  "Pembayaran Dikonfirmasi": "Payment Confirmed",
  "Pembayaran pesanan berhasil dikonfirmasi": "Order payment confirmed successfully",
  "Pembayaran sudah dikonfirmasi": "Payment already confirmed",
  "Sudah dikonfirmasi": "Confirmed",
  "Belum dikonfirmasi": "Not confirmed",
  "Lihat Bukti": "View Proof",
  "Instruksi Pembayaran & Kebijakan Toko": "Payment Instructions & Store Policies",
  "Kode QR pembayaran tersedia di halaman toko atau pelacakan pesanan.": "Payment QR code is available on the store or order tracking page.",
  "Pesanan berhasil dibuat": "Order created successfully",
  "Metode Pembayaran tersimpan": "Payment method saved",
  "Pilih file gambar bukti pembayaran": "Select payment proof image file",
  "Format gambar JPG, PNG, WEBP, atau GIF": "Image format JPG, PNG, WEBP, or GIF",
  "Kembali ke Toko": "Back to Store",
  "Pertanyaan Umum": "Frequently Asked Questions",
  "Hubungi Penjual": "Contact Seller",
  "Pembayaran dilakukan langsung kepada penjual melalui metode pembayaran yang dipilih. EazZy Apps hanya menyediakan halaman toko dan pencatatan pesanan, tidak menampung dana, dan tidak mengambil potongan transaksi.": "Payment is made directly to the seller via the selected payment method. EazZy Apps only provides the store page and order recording, does not hold funds, and does not take any transaction cut.",
  "Baris / halaman": "Rows / page",
  "Ukuran halaman": "Page size",
  "Navigasi halaman": "Pagination",
  "Halaman pertama": "First page",
  "Halaman sebelumnya": "Previous page",
  "Halaman berikutnya": "Next page",
  "Halaman terakhir": "Last page",
  "Menampilkan {from}–{to} dari {total} {label}": "Showing {from}–{to} of {total} {label}",
  "Menampilkan {from}–{to} dari {total} data": "Showing {from}–{to} of {total} items",
  "Cari produk...": "Search products...",
  "Cari kategori...": "Search categories...",
  "Cari produk atau SKU...": "Search product or SKU...",
  "Cari pelanggan...": "Search customers...",
  "Cari pesanan...": "Search orders...",
  "Bagikan Toko": "Share Store",
  "Geser untuk melihat produk pilihan dari {name}.": "Swipe to see featured products from {name}.",
  "Dapat menggunakan format tebal, miring, daftar, dan tautan.": "Supports bold, italic, lists, and links.",
  "Produk Pilihan": "Featured Products",
  "Pindai kode QR atau salin tautan toko ini.": "Scan the QR code or copy this store link.",
  "Salin Link": "Copy Link",
  "Unduh QR": "Download QR",
  "Tautan disalin": "Link copied",
  "Gagal memuat QR Code": "Failed to load QR Code",
  "Gagal mengunduh QR": "Failed to download QR",
  "Bagikan": "Share",
  "Bagikan Produk": "Share Product",
  "Bagikan Pelacakan": "Share Tracking",
  "Bagikan Tautan Lacak": "Share Tracking Link",
  "Bagikan Pesanan": "Share Order",
  "Pindai kode QR atau salin tautan produk ini.": "Scan the QR code or copy this product link.",
  "Pindai kode QR atau bagikan tautan untuk melacak pesanan ini.": "Scan the QR code or share the link to track this order.",
  "Bagikan produk ini": "Share this product",
  "Bagikan toko ini": "Share this store",
  "Pindai QR untuk melacak pesanan": "Scan QR to track order",
  "Pindai QR ini dengan kamera smartphone untuk membuka halaman pelacakan pesanan.": "Scan this QR with your smartphone camera to open the order tracking page.",
  "QR Lacak Pesanan": "Order Tracking QR",
  "QR Lacak Pesanan untuk Pembeli": "Order Tracking QR for Buyer",
  "Tunjukkan atau cetak QR ini agar pembeli dapat memindai dan melacak pesanan di smartphone.": "Show or print this QR so buyers can scan and track the order on their smartphone.",
  "Scan QR": "Scan QR",
  "Pindai QR": "Scan QR",
  "Arahkan kamera ke kode QR pesanan atau tautan toko.": "Point the camera at the order QR code or store link.",
  "Meminta akses kamera...": "Requesting camera access...",
  "Kamera tidak dapat diakses": "Camera unavailable",
  "Browser ini belum mendukung pemindaian QR kamera. Gunakan kamera ponsel untuk memindai QR atau ketik nomor pesanan.": "This browser does not support camera QR scanning yet. Use your phone camera to scan the QR or type the order number.",
  "QR tidak dikenali. Pastikan kode QR berasal dari EazZy Apps.": "QR not recognized. Make sure the QR code is from EazZy Apps.",
  "Tutup kamera": "Close camera",
  "Pindai QR untuk melacak": "Scan QR to track",
  "Unduh QR Pelacakan": "Download Tracking QR",
  "Gagal membagikan": "Failed to share",
  "Cek toko {name} di EazZy Apps:": "Check out {name} on EazZy Apps:",
  "Cek produk {name} di {store}:": "Check out {name} at {store}:",
  "Lacak pesanan {number} di EazZy Apps:": "Track order {number} on EazZy Apps:",
  "Toko sedang offline (private). Aktifkan toko online untuk membagikan QR pelacakan publik.": "The store is offline (private). Turn the store online to share the public tracking QR.",
  "Toko sedang offline (private). Halaman lacak publik tidak aktif hingga toko online.": "The store is offline (private). The public tracking page is inactive until the store is online.",
  "Grafik penjualan harian": "Daily sales chart",
  "Grafik tidak tersedia": "Chart unavailable",
  "Penjualan Harian": "Daily Sales",
  "Masuk": "Sign in",
  "Daftar": "Sign up",
  "Daftar Gratis": "Start Free",
  "Mulai Gratis": "Start Free",
  "Fitur": "Features",
  "Cara Kerja": "How it works",
  "Peran": "Roles",
  "Lihat Katalog": "View Catalog",
  "Tentang": "About",
  "Lacak Pesanan": "Track Order",
  "Lacak Resi": "Track Order",
  "Beranda": "Home",
  "Kembali": "Back",
  "Kembali ke Beranda": "Back to Home",
  "Simpan": "Save",
  "Simpan Perubahan": "Save Changes",
  "Batal": "Cancel",
  "Hapus": "Delete",
  "Edit": "Edit",
  "Detail": "Details",
  "Tambah": "Add",
  "Tambah Produk": "Add Product",
  "Tambah Kategori": "Add Category",
  "Tambah Pegawai": "Add Employee",
  "Tambah Owner": "Add Owner",
  "Pesanan Manual": "Manual Order",
  "Tutup": "Close",
  "Keluar": "Sign out",
  "Akun": "Account",
  "Toko Saya": "My Store",
  "Produk": "Products",
  "Kategori": "Categories",
  "Pesanan": "Orders",
  "Pelanggan": "Customers",
  "Laporan": "Reports",
  "Pegawai": "Employees",
  "Ringkasan": "Overview",
  "Administrasi": "Administration",
  "Ringkasan & Profil": "Overview & Profile",
  "Penjualan": "Sales",
  "Operasional": "Operations",
  "Menu": "Menu",
  "Buka menu navigasi": "Open navigation menu",
  "Navigasi utama": "Main navigation",
  "Pemilik Toko": "Store Owners",
  "Semua Toko": "All Stores",
  "Cari...": "Search...",
  "Cari menu": "Search menu",
  "Cari menu...": "Search menu...",
  "Hasil pencarian": "Search results",
  "Menu tidak ditemukan": "No menu found",
  "Cari produk...": "Search products...",
  "Cari pesanan...": "Search orders...",
  "Cari pelanggan...": "Search customers...",
  "Semua Kategori": "All Categories",
  "Semua Status": "All Statuses",
  "Semua Pembayaran": "All Payments",
  "Filter": "Filter",
  "Aksi": "Actions",
  "Nama": "Name",
  "Harga": "Price",
  "Stok": "Stock",
  "Status": "Status",
  "Total": "Total",
  "Tanggal": "Date",
  "Pelanggan": "Customer",
  "Pembayaran": "Payment",
  "Pengiriman": "Shipping",
  "Catatan": "Notes",
  "Alamat": "Address",
  "Telepon": "Phone",
  "Email": "Email",
  "Kota": "City",
  "Provinsi": "Province",
  "Kode Pos": "Postal Code",
  "Deskripsi": "Description",
  "Aktif": "Active",
  "Nonaktif": "Inactive",
  "Tersedia": "Available",
  "Habis": "Out of stock",
  "Pilih Varian": "Select Variant",
  "Pilih Kategori": "Select Category",
  "Keranjang": "Cart",
  "Checkout": "Checkout",
  "Tambah ke Keranjang": "Add to Cart",
  "Lanjutkan Belanja": "Continue Shopping",
  "Kirim Pesanan": "Place Order",
  "Ringkasan Pesanan": "Order Summary",
  "Subtotal": "Subtotal",
  "Ongkos Kirim": "Shipping Cost",
  "Diskon": "Discount",
  "Metode": "Method",
  "Sumber": "Source",
  "Item": "Items",
  "Jumlah": "Quantity",
  "SKU": "SKU",
  "Varian": "Variants",
  "Gambar": "Images",
  "Unggah Gambar": "Upload Image",
  "Hapus Gambar": "Remove Image",
  "Belum ada data": "No data yet",
  "Belum ada produk": "No products yet",
  "Belum ada pesanan": "No orders yet",
  "Belum ada pelanggan": "No customers yet",
  "Belum ada kategori": "No categories yet",
  "Belum ada pegawai": "No employees yet",
  "Belum ada toko": "No stores yet",
  "Hubungi Penjual": "Contact Seller",
  "Info Toko": "Store Info",
  "Produk Pilihan": "Featured Products",
  "Katalog Produk": "Product Catalog",
  "Cari produk atau SKU...": "Search product or SKU...",
  "Masuk ke Akun": "Sign in to your account",
  "Belum punya akun?": "Don't have an account?",
  "Sudah punya akun?": "Already have an account?",
  "Daftar sebagai Owner": "Register as Owner",
  "Buat akun owner dan toko Anda dalam hitungan detik.": "Create your owner account and store in seconds.",
  "Nama lengkap": "Full name",
  "Nama toko": "Store name",
  "Kata sandi": "Password",
  "Konfirmasi kata sandi": "Confirm password",
  "Lupa kata sandi?": "Forgot password?",
  "Masuk sekarang": "Sign in",
  "Buat akun gratis": "Create free account",
  "Kata sandi minimal 8 karakter": "Password at least 8 characters",
  "Lupa Kata Sandi": "Forgot Password",
  "Kirim instruksi reset": "Send reset instructions",
  "Kembali ke halaman masuk": "Back to sign in",
  "Toko online & manajemen bisnis dalam satu aplikasi": "Online store & business management in one app",
  "EazZy Apps membantu UMKM membuat toko online, mengelola produk, pesanan, stok, pegawai, laporan penjualan, serta menerima pembayaran langsung ke toko — gratis, cepat, dan mudah.": "EazZy Apps helps small businesses launch an online store, manage products, orders, stock, employees, and sales reports, and receive payments directly to the store — free, fast, and easy.",
  "EazZy Apps membantu UMKM membuat toko online, mengelola produk, pesanan, stok, pegawai, dan laporan penjualan — gratis, cepat, dan mudah.": "EazZy Apps helps small businesses launch an online store, manage products, orders, stock, employees, and sales reports — free, fast, and easy.",
  "Toko online & offline (publik / private)": "Online & offline store (public / private)",
  "Pembayaran langsung ke pemilik toko": "Direct payment to store owner",
  "Lacak pesanan & unggah bukti bayar": "Track orders & upload payment proof",
  "Katalog, stok, laporan & ekspor": "Catalog, stock, reports & export",
  "Pemilik usaha & pegawai": "Business owners & staff",
  "Mode Toko": "Store Mode",
  "Publik atau private": "Public or private",
  "Tanpa biaya langganan & potongan": "No subscription fees or commission",
  "Pembayaran langsung ke toko": "Direct payment to store",
  "Transfer / QRIS • bukti diunggah": "Transfer / QRIS • proof uploaded",
  "Dikonfirmasi": "Confirmed",
  "Toko publik": "Public store",
  "Tampil di pencarian publik": "Shown in public search",
  "Tanpa dana ditampung platform": "No funds held by the platform",
  "Toko Online & Offline": "Online & Offline Store",
  "Toko online tampil di pencarian publik dan website; mode offline bersifat private untuk pemakaian internal tanpa muncul di pencarian.": "Online stores appear in public search and on the website; offline mode is private for internal use and does not appear in search.",
  "Pembayaran Langsung ke Toko": "Direct Payment to Store",
  "Atur metode transfer bank, QRIS, e-wallet, COD, dan instruksi pembayaran sendiri — platform tidak menampung dana atau mengambil potongan.": "Set your own bank transfer, QRIS, e-wallet, COD, and payment instructions — the platform holds no funds and takes no commission.",
  "Lacak Pesanan & Bukti Bayar": "Order Tracking & Payment Proof",
  "Pembeli dapat melacak pesanan, melihat instruksi pembayaran, mengunggah bukti bayar, dan penjual mengonfirmasi pembayaran.": "Buyers can track orders, see payment instructions, upload payment proof, and sellers confirm payments.",
  "FAQ & Kebijakan Toko": "Store FAQ & Policies",
  "Tampilkan FAQ serta kebijakan pengiriman, retur, garansi, pembatalan, dan jam layanan di storefront dan dokumen.": "Show FAQ and shipping, return, warranty, cancellation, and service-hour policies on the storefront and documents.",
  "Terima pesanan dari storefront atau catat manual, kelola status pembayaran, pengiriman, dan nomor resi.": "Receive storefront orders or record them manually, manage payment status, shipments, and tracking numbers.",
  "Laporan & Ekspor Dokumen": "Reports & Document Export",
  "Pantau pendapatan, produk terlaris, dan stok menipis; cetak faktur, kwitansi, thermal, PDF, Excel, dan CSV.": "Monitor revenue, top products, and low stock; print invoices, receipts, thermal prints, PDF, Excel, and CSV.",
  "Pegawai & Izin Fleksibel": "Staff & Flexible Permissions",
  "Kelola akun pegawai dengan izin fleksibel untuk produk, pesanan, dan stok toko.": "Manage staff accounts with flexible permissions for store products, orders, and inventory.",
  "Pencarian Produk & Discover": "Product Search & Discover",
  "Jelajahi produk dan toko online berdasarkan kategori, kota, dan harga dari satu etalase publik.": "Browse products and online stores by category, city, and price from one public showcase.",
  "Pilih nama toko dan slug halaman publik Anda, lalu tentukan mode online (publik) atau offline (private).": "Choose your store name and public page slug, then select online (public) or offline (private) mode.",
  "Tambahkan produk & pembayaran": "Add products & payment",
  "Unggah produk, atur harga, varian, stok, metode pembayaran, FAQ, dan kebijakan transaksi toko.": "Upload products, set prices, variants, stock, payment methods, FAQ, and store transaction policies.",
  "Bagikan atau gunakan internal": "Share or use internally",
  "Mode online tampil di pencarian publik; mode offline hanya dipakai internal tanpa muncul di website.": "Online mode appears in public search; offline mode is only used internally and never appears on the website.",
  "Terima pesanan & pantau": "Receive orders & monitor",
  "Pembeli memilih metode bayar, mengunggah bukti, dan melacak pesanan; penjual mengonfirmasi dan memantau laporan.": "Buyers choose a payment method, upload proof, and track orders; sellers confirm and monitor reports.",
  "Mengelola profil dan landing page toko, produk, stok, pesanan, pembayaran, laporan, serta akun pegawai.": "Manage store profile and landing page, products, stock, orders, payments, reports, and staff accounts.",
  "Pengaturan toko, mode online/offline & landing page": "Store settings, online/offline mode & landing page",
  "Metode pembayaran, FAQ & kebijakan": "Payment methods, FAQ & policies",
  "Pesanan, pembayaran, laporan & ekspor": "Orders, payments, reports & export",
  "Master": "Master",
  "Daftar gratis hari ini. Tidak perlu kartu kredit — pembayaran langsung ke toko Anda.": "Sign up free today. No credit card required — payments go directly to your store.",
  "Jelajahi produk dan toko online di EazZy Apps, lalu lacak pesanan serta unggah bukti pembayaran.": "Browse products and online stores on EazZy Apps, then track orders and upload payment proof.",
  "Tambahkan produk, atur mode online/offline dan pembayaran langsung ke toko, lalu pantau laporan penjualan.": "Add products, set online/offline mode and direct store payments, then monitor sales reports.",
  "Gratis untuk UMKM": "Free for Small Businesses",
  "Semua fitur inti untuk menjalankan toko online tanpa biaya langganan.": "All core features to run an online store with no subscription fees.",
  "Kenapa EazZy Apps": "Why EazZy Apps",
  "Fitur Lengkap": "Complete Features",
  "Satu aplikasi untuk seluruh operasional toko Anda.": "One app for your entire store operation.",
  "Tiga langkah mudah": "Three easy steps",
  "Mulai berjualan dalam waktu singkat.": "Start selling in minutes.",
  "Daftar & buat toko": "Register & create store",
  "Pilih nama toko dan slug halaman publik Anda, sistem langsung menyiapkan katalog dan kategori dasar.": "Choose your store name and public page slug; the system prepares your catalog and base categories.",
  "Tambahkan produk": "Add products",
  "Unggah foto, atur harga, varian, kategori, dan stok produk Anda.": "Upload photos, set price, variants, category, and stock.",
  "Bagikan & jual": "Share & sell",
  "Bagikan halaman toko publik, terima pesanan, lalu kelola pengiriman dan laporan.": "Share your public store page, receive orders, then manage shipping and reports.",
  "Pemilik Usaha": "Store Owner",
  "Pegawai": "Staff",
  "Mengelola profil dan landing page toko, produk, stok, pesanan, laporan, serta akun pegawai.": "Manage store profile and landing page, products, stock, orders, reports, and staff accounts.",
  "Membantu operasional toko sesuai izin: produk, pesanan, dan stok.": "Help store operations based on permissions: products, orders, and stock.",
  "Siap memulai toko online Anda?": "Ready to start your online store?",
  "Daftar gratis hari ini. Tidak perlu kartu kredit.": "Sign up free today. No credit card required.",
  "Hak cipta": "Copyright",
  "Semua hak dilindungi.": "All rights reserved.",
  "Pendapatan": "Revenue",
  "Pesanan Masuk": "Orders",
  "Produk Aktif": "Active Products",
  "Stok Menipis": "Low Stock",
  "Periode": "Period",
  "hari": "days",
  "7 hari": "7 days",
  "30 hari": "30 days",
  "90 hari": "90 days",
  "Penjualan Harian": "Daily Sales",
  "Produk Terlaris": "Top Products",
  "Status Pesanan": "Order Status",
  "Stok Menipis / Habis": "Low / Out of Stock",
  "Pesanan Terbaru": "Recent Orders",
  "Aksi Cepat": "Quick Actions",
  "Lihat Toko": "View Store",
  "Profil Toko": "Store Profile",
  "Landing Page": "Landing Page",
  "Slug Toko": "Store Slug",
  "Warna Tema": "Theme Color",
  "Logo Toko": "Store Logo",
  "Banner Toko": "Store Banner",
  "Judul Hero": "Hero Title",
  "Subjudul Hero": "Hero Subtitle",
  "Gambar Hero": "Hero Image",
  "Pengumuman": "Announcement",
  "Judul Tentang": "About Title",
  "Teks Tentang": "About Text",
  "Media Sosial": "Social Media",
  "Info Dasar": "Basic Info",
  "Stok": "Stock",
  "Judul": "Title",
  "Harga Jual": "Selling Price",
  "Harga Coret": "Compare Price",
  "Harga Coret (Harga Modal/HPP)": "Compare Price (Cost Price/COGS)",
  "Contoh: 25.000": "Example: 25.000",
  "Opsional; tampil dicoret jika lebih tinggi dari harga jual.": "Optional; shown struck through when higher than the selling price.",
  "Berat (gram)": "Weight (grams)",
  "Unggulan": "Featured",
  "Tampilkan di katalog": "Show in catalog",
  "Varian Produk": "Product Variants",
  "Tambah Varian": "Add Variant",
  "Nama Varian": "Variant Name",
  "Harga Varian": "Variant Price",
  "Gambar Produk": "Product Images",
  "Simpan Produk": "Save Product",
  "Nama Kategori": "Category Name",
  "Jumlah produk": "Product count",
  "Tanggal dibuat": "Created at",
  "Detail Pesanan": "Order Details",
  "Ubah Status": "Update Status",
  "Tambah Pengiriman": "Add Shipment",
  "Kurir": "Courier",
  "Nomor Resi": "Tracking Number",
  "Update Pengiriman": "Update Shipment",
  "Pilih Pelanggan": "Select Customer",
  "Pelanggan Baru": "New Customer",
  "Tambah Item": "Add Item",
  "Pilih Produk": "Select Product",
  "Hitung Total": "Calculate Total",
  "Simpan Pesanan": "Save Order",
  "Nama Pegawai": "Employee Name",
  "Izin Produk": "Products Permission",
  "Izin Pesanan": "Orders Permission",
  "Izin Stok": "Inventory Permission",
  "Profil Akun": "Account Profile",
  "Ubah Kata Sandi": "Change Password",
  "Kata sandi saat ini": "Current password",
  "Kata sandi baru": "New password",
  "Ringkasan Sistem": "System Overview",
  "Total Toko": "Total Stores",
  "Toko Aktif": "Active Stores",
  "Total Owner": "Total Owners",
  "Total Produk": "Total Products",
  "Total Pesanan": "Total Orders",
  "Toko Terbaru": "Recent Stores",
  "Kelola Toko": "Manage Stores",
  "Nonaktifkan": "Deactivate",
  "Aktifkan": "Activate",
  "Reset Kata Sandi": "Reset Password",
  "Kata sandi baru pengguna": "New user password",
  "Cari nomor pesanan atau resi": "Search order number or tracking number",
  "Lacak": "Track",
  "Pesanan tidak ditemukan": "Order not found",
  "Toko tidak ditemukan": "Store not found",
  "Halaman tidak ditemukan": "Page not found",
  "Halaman yang Anda cari tidak tersedia.": "The page you are looking for is unavailable.",
  "Status Pengiriman": "Shipment Status",
  "Riwayat Pengiriman": "Shipment History",
  "Belum ada pengiriman": "No shipment yet",
  "Konfirmasi": "Confirm",
  "Ya, lanjutkan": "Yes, continue",
  "Pesanan berhasil dibuat": "Order created successfully",
  "Produk berhasil disimpan": "Product saved",
  "Perubahan tersimpan": "Changes saved",
  "Pesanan diperbarui": "Order updated",
  "Pengiriman diperbarui": "Shipment updated",
  "Terjadi kesalahan": "Something went wrong",
  "Memproses...": "Processing...",
  "Masuk dengan email dan kata sandi Anda.": "Sign in with your email and password.",
  "Akun owner baru": "New owner account",
  "Nama toko akan menjadi alamat halaman publik toko Anda.": "Store name becomes your public store page address.",
  "Kategori usaha": "Business category",
  "Pilih kategori usaha": "Choose business category",
  "Subkategori usaha": "Business subcategory",
  "Pilih subkategori": "Choose subcategory",
  "Pilih kategori usaha terlebih dahulu": "Choose a business category first",
  "Opsional, membantu pembeli memahami jenis usaha Anda.": "Optional, helps buyers understand your business type.",
  "Opsional, sesuai kategori usaha yang dipilih.": "Optional, matches the selected business category.",
  "Kategori produk awal": "Initial product categories",
  "Jenis usaha": "Business type",
  "Semua Jenis Usaha": "All Business Types",
  "Makanan": "Food",
  "Minuman": "Beverage",
  "Pakaian": "Apparel",
  "Elektronik": "Electronics",
  "Lainnya": "Others",
  "Kesehatan": "Health",
  "Kecantikan": "Beauty",
  "Kerajinan": "Crafts",
  "Jasa": "Services",
  "Kuliner & F&B": "Food & Beverage",
  "Sembako & Kelontong": "Groceries & General Store",
  "Fashion & Aksesoris": "Fashion & Accessories",
  "Kecantikan & Perawatan Diri": "Beauty & Personal Care",
  "Kesehatan & Herbal": "Health & Herbal",
  "Elektronik & Gadget": "Electronics & Gadgets",
  "Rumah Tangga & Furnitur": "Home & Furniture",
  "Bayi & Anak": "Baby & Kids",
  "Olahraga & Outdoor": "Sports & Outdoor",
  "Hobi, Buku & Koleksi": "Hobbies, Books & Collectibles",
  "Kerajinan & Souvenir": "Crafts & Souvenirs",
  "Otomotif & Aksesoris": "Automotive & Accessories",
  "Pertanian & Bahan Baku": "Agriculture & Raw Materials",
  "Hewan & Pet Shop": "Pets & Pet Shop",
  "Percetakan & Fotografi": "Printing & Photography",
  "Grosir & B2B": "Wholesale & B2B",
  "Digital & Kreatif": "Digital & Creative",
  "Properti & Sewa": "Property & Rentals",
  "Pilih produk": "Choose product",
  "Belum ada item": "No items yet",
  "Keranjang kosong": "Your cart is empty",
  "Mulai belanja": "Start shopping",
  "Data pelanggan": "Customer details",
  "Alamat pengiriman": "Shipping address",
  "Pesan untuk penjual": "Message for seller",
  "Pesanan Anda": "Your Order",
  "Simpan pesanan": "Place order",
  "Nomor pesanan": "Order number",
  "Simpan nomor pesanan ini untuk melacak status pesanan Anda.": "Save this order number to track your order status.",
  "Lihat Status Pesanan": "View Order Status",
  "Produk berhasil ditambahkan ke keranjang": "Product added to cart",
  "Katalog": "Catalog",
  "Semua Produk": "All Products",
  "Ubah": "Edit",
  "Pilih": "Select",
  "Hapus?": "Delete?",
  "Data akan dihapus permanen.": "This data will be permanently deleted.",
  "Kembali ke Aplikasi": "Back to App",
  "Email atau kata sandi salah": "Invalid email or password",
  "Berhasil": "Success",
  "Kesalahan": "Error",
  "Informasi": "Information",
  "Peringatan": "Warning",
  "Pemberitahuan": "Notice",
  "Anda telah keluar": "You have signed out",
  "Berhasil masuk": "Signed in successfully",
  "Akun berhasil dibuat": "Account created successfully",
  "Perubahan tersimpan": "Changes saved",
  "Kata sandi berhasil diubah": "Password changed successfully",
  "Kata sandi berhasil direset": "Password reset successfully",
  "Owner berhasil dibuat": "Owner created successfully",
  "Pegawai disimpan": "Employee saved",
  "Pesanan diperbarui": "Order updated",
  "Pengiriman diperbarui": "Shipment updated",
  "Produk berhasil disimpan": "Product saved",
  "Kategori disimpan": "Category saved",
  "Pesanan berhasil dibuat": "Order created successfully",
  "Gambar berhasil diunggah": "Image uploaded successfully",
  "Gambar berhasil diunggah ({size})": "Image uploaded successfully ({size})",
  "Gambar otomatis dikonversi ke WebP di bawah 500 KB.": "Images are automatically converted to WebP under 500 KB.",
  "Pesanan Diterima": "Order Received",
  "Status saat ini": "Current status",
  "Produk dihapus": "Product deleted",
  "Kategori dihapus": "Category deleted",
  "Pesanan ditemukan": "Order found",
  "Produk dihapus dari keranjang": "Product removed from cart",
  "Email dan kata sandi wajib diisi": "Email and password are required",
  "Semua kolom wajib diisi": "All fields are required",
  "Kata sandi minimal 8 karakter": "Password must be at least 8 characters",
  "Konfirmasi kata sandi tidak cocok": "Password confirmation does not match",
  "Nama dan nomor telepon wajib diisi": "Name and phone number are required",
  "Nama dan harga produk wajib diisi": "Product name and price are required",
  "Nama varian wajib diisi": "Variant name is required",
  "Nama kategori wajib diisi": "Category name is required",
  "Nama wajib diisi": "Name is required",
  "Nama pelanggan wajib diisi": "Customer name is required",
  "Tambahkan minimal satu item": "Add at least one item",
  "Lengkapi data dengan benar (kata sandi minimal 8 karakter)": "Complete the data correctly (password at least 8 characters)",
  "Masukkan minimal 3 karakter": "Enter at least 3 characters",
  "Masukkan email terlebih dahulu": "Enter your email first",
  "Instruksi reset dikirim": "Reset instructions sent",
  "Gagal memuat halaman": "Failed to load page",
  "Akses ditolak": "Access denied",
  "Tema gelap diaktifkan": "Dark theme enabled",
  "Tema terang diaktifkan": "Light theme enabled",
  "Sesi Anda telah berakhir. Silakan masuk kembali.": "Your session has expired. Please sign in again.",
  "Gagal mengunggah gambar": "Failed to upload image",
  "{field} wajib diisi": "{field} is required",
  "{field} minimal {min} karakter": "{field} must be at least {min} characters",
  "{field} maksimal {max} karakter": "{field} must be at most {max} characters",
  "{field} minimal {min}": "{field} must be at least {min}",
  "{field} maksimal {max}": "{field} must be at most {max}",
  "{field} harus berupa angka": "{field} must be a number",
  "Format email tidak valid": "Invalid email format",
  "Periksa kembali isian yang ditandai": "Please check the highlighted fields",
  "Dibuat otomatis dari nama produk.": "Generated automatically from the product name.",
  "Slug dibuat otomatis dan tidak dapat diubah.": "Slug is generated automatically and cannot be changed.",
  "Peran tidak dapat diubah": "Role cannot be changed",
  "Nomor pesanan atau resi": "Order number or tracking number",
  "Otomatis dari nama": "Automatic from name",
  "Jumlah tidak valid": "Invalid quantity",
  "Kurir wajib diisi": "Courier is required",
  "Nama toko akan menjadi alamat halaman publik toko Anda.": "Your store name will become your public store page address.",
  "Pilih tanggal": "Select date",
  "Dari Tanggal": "Start Date",
  "Sampai Tanggal": "End Date",
  "Terapkan": "Apply",
  "Tanggal selesai harus sama dengan atau setelah tanggal mulai": "End date must be on or after the start date",
  "Gagal memuat laporan": "Failed to load report",
  "Rentang tanggal tidak lengkap": "Date range is incomplete",
  "Jelajah": "Explore",
  "Populer": "Popular",
  "Etalase EazZy Apps": "EazZy Apps Marketplace",
  "Halo, {name}": "Hello, {name}",
  "Jelajahi produk dari semua toko aktif dalam satu tempat.": "Explore products from all active stores in one place.",
  "Kategori Populer": "Popular Categories",
  "Semua Kota": "All Cities",
  "Urutkan": "Sort",
  "Terpopuler": "Most Popular",
  "Terbaru": "Newest",
  "Harga Terendah": "Lowest Price",
  "Harga Tertinggi": "Highest Price",
  "Reset": "Reset",
  "Cari produk atau toko...": "Search products or stores...",
  "Produk Populer": "Popular Products",
  "Produk terlaris dari seluruh toko aktif.": "Best-selling products from all active stores.",
  "Produk Terbaru": "Newest Products",
  "Produk yang baru ditambahkan oleh toko.": "Recently added products from stores.",
  "Produk Unggulan": "Featured Products",
  "Pilihan unggulan dari pemilik toko.": "Curated picks from store owners.",
  "Promo & Diskon": "Deals & Discounts",
  "Produk dengan harga spesial dari seluruh toko.": "Special-price products from all stores.",
  "Toko": "Stores",
  "Toko aktif di EazZy Apps.": "Active stores on EazZy Apps.",
  "Semua": "All",
  "Hasil Pencarian": "Search Results",
  "Gunakan pencarian dan filter di atas untuk menemukan produk.": "Use the search and filters above to find products.",
  "{count} produk ditemukan": "{count} products found",
  "Memuat produk...": "Loading products...",
  "Muat Lebih Banyak": "Load More",
  "Lihat Produk": "View Product",
  "Kunjungi Toko": "Visit Store",
  "{count} terjual": "{count} sold",
  "{count} produk": "{count} products",
  "Toko Online": "Online Store",
  "Temukan produk pilihan dari toko ini.": "Discover great products from this store.",
  "Coba ubah kata kunci atau filter lokasi.": "Try changing the keywords or location filter.",
  "Belum ada toko aktif": "No active stores yet",
  "Toko yang aktif akan muncul di sini.": "Active stores will appear here.",
  "Produk tidak ditemukan": "No products found",
  "Coba ubah kata kunci atau filter.": "Try changing the keywords or filters.",
  "Produk dari toko aktif akan muncul di sini.": "Products from active stores will appear here.",
  "Filter direset": "Filters reset",
  "Memuat...": "Loading...",
  "Gagal memuat data": "Failed to load data",
  "Coba Lagi": "Try Again",
  "Kelola toko Anda dari dashboard": "Manage your store from the dashboard",
  "Tambahkan produk, atur pesanan, dan pantau laporan penjualan.": "Add products, manage orders, and monitor sales reports.",
  "Produk tidak ditemukan di toko ini": "Product not found in this store",
  "Ekspor": "Export",
  "Ekspor / Cetak": "Export / Print",
  "Ekspor Data": "Export Data",
  "Ekspor Laporan": "Export Report",
  "Format": "Format",
  "Ukuran Kertas": "Paper Size",
  "Orientasi": "Orientation",
  "Margin": "Margin",
  "Portrait": "Portrait",
  "Landscape": "Landscape",
  "Cetak": "Print",
  "Cetak / Print": "Print",
  "Cetak Sekarang": "Print Now",
  "Cetak / Ekspor Dokumen": "Print / Export Document",
  "Dicetak": "Printed",
  "Halaman": "Page",
  "Dokumen": "Document",
  "Jenis Dokumen": "Document Type",
  "Faktur / Invoice": "Invoice",
  "Bukti Pembayaran": "Payment Receipt",
  "Pilih format dan pengaturan kertas sebelum ekspor atau cetak.": "Choose format and paper settings before exporting or printing.",
  "Pengaturan kertas hanya berlaku untuk PDF dan Cetak.": "Paper settings only apply to PDF and Print.",
  "Pilih jenis dokumen, format, dan pengaturan kertas sebelum ekspor atau cetak.": "Choose document type, format, and paper settings before exporting or printing.",
  "Faktur cocok untuk kertas A4/F4 portrait. Bukti pembayaran default kertas thermal 80 mm; pilih A5/A4 untuk format lembaran.": "Invoices fit A4/F4 portrait. Payment receipts default to 80 mm thermal paper; choose A5/A4 for sheet format.",
  "Jumlah data": "Total rows",
  "Tidak ada data untuk diekspor": "No data to export",
  "Belum ada data untuk diekspor": "No data available to export",
  "File berhasil diunduh": "File downloaded successfully",
  "Gagal mengekspor data": "Failed to export data",
  "Dokumen siap dicetak": "Document ready to print",
  "Popup diblokir browser. Izinkan popup untuk mencetak.": "Popup was blocked by the browser. Allow popups to print.",
  "Gagal memuat pustaka ekspor": "Failed to load export library",
  "Laporan Penjualan": "Sales Report",
  "Laporan Stok": "Stock Report",
  "Keterangan": "Description",
  "Nilai": "Value",
  "Terima kasih telah berbelanja di": "Thank you for shopping at",
  "Terima kasih telah berbelanja": "Thank you for shopping",
  "Dibayarkan oleh": "Paid by",
  "Ditagihkan kepada": "Bill to",
  "Informasi Dokumen": "Document Info",
  "Normal (12 mm)": "Normal (12 mm)",
  "Sempit (6 mm)": "Narrow (6 mm)",
  "Lebar (20 mm)": "Wide (20 mm)",
  "Pendapatan Lunas": "Paid Revenue",
  "Perlu Diproses": "Needs Processing",
  "Stok Habis": "Out of Stock",
  "Nomor": "Number",
  "No. Pesanan": "Order No.",
  "Harga Coret": "Compare Price",
  "Varian": "Variants",
  "Ya": "Yes",
  "Tidak": "No",
  "Daftar Produk & Stok": "Product & Stock List",
  "Daftar Pesanan": "Order List",
  "Daftar Pelanggan": "Customer List",
  "Pengguna": "Users",
  "Manajemen Pengguna": "User Management",
  "Kelola akun pemilik dan pegawai beserta izin aksesnya.": "Manage the owner and staff accounts along with their access permissions.",
  "Kontrol akses": "Access control",
  "Pemilik & pegawai": "Owner & staff",
  "Daftar Pengguna": "User List",
  "Cari nama atau email": "Search name or email",
  "Reset Sandi": "Reset Password",
  "Tidak ada pengguna yang cocok": "No matching users",
  "Coba ubah kata kunci pencarian atau filter status.": "Try changing the search keyword or status filter.",
  "Dibuat": "Created",
  "Total Pengguna": "Total Users",
  "Pegawai Aktif": "Active Staff",
  "Pegawai Nonaktif": "Inactive Staff",
  "Akses Terbatas": "Limited Access",
  "akun": "accounts",
  "izin sebagian": "partial access",
  "Tanpa izin": "No permissions",
  "Pegawai hanya dapat membuka menu sesuai izin yang dipilih.": "Staff can only open menus matching the selected permissions.",
  "Akun aktif (dapat masuk ke aplikasi)": "Active account (can sign in to the app)",
  "Pilih minimal satu izin akses": "Select at least one access permission",
  "Atur ulang kata sandi untuk {name} ({email}).": "Reset the password for {name} ({email}).",
  "Simpan Kata Sandi": "Save Password",
  "Kata sandi pegawai berhasil direset": "Staff password reset successfully",
  "Nonaktifkan Akun?": "Deactivate Account?",
  "Aktifkan Akun?": "Activate Account?",
  "Pegawai tidak akan dapat masuk ke aplikasi.": "The staff member will no longer be able to sign in to the app.",
  "Pegawai akan dapat kembali masuk ke aplikasi.": "The staff member will be able to sign in to the app again.",
  "Pegawai dinonaktifkan": "Staff deactivated",
  "Pegawai diaktifkan": "Staff activated",
  "Hapus Pegawai?": "Delete Staff?",
  "Pegawai {name} akan dihapus permanen dan tidak dapat masuk lagi.": "Staff {name} will be permanently deleted and can no longer sign in.",
  "Pegawai dihapus": "Staff deleted",
  "Hapus Pengguna?": "Delete User?",
  "Hapus Pengguna": "Delete User",
  "Hapus Permanen": "Delete Permanently",
  "Menghapus pemilik toko akan menghapus toko {store} beserta produk, pesanan, pelanggan, media, dan seluruh data terkait secara permanen. Tindakan ini tidak dapat dibatalkan.": "Deleting the store owner will permanently delete the store {store} along with its products, orders, customers, media, and all related data. This action cannot be undone.",
  "Akun {name} akan dihapus permanen. Tindakan ini tidak dapat dibatalkan.": "The account {name} will be permanently deleted. This action cannot be undone.",
  "Tidak dapat menghapus akun sendiri": "Cannot delete your own account",
  "Pengguna dan seluruh data terkait berhasil dihapus": "User and all related data deleted successfully",
  "Pengguna berhasil dihapus": "User deleted successfully",
  "Hanya akun master yang dapat menghapus pengguna": "Only the master account can delete users",
  "Hanya akun master yang dapat melakukan aksi ini": "Only the master account can perform this action",
  "Hanya akun master yang dapat memberikan peran master": "Only the master account can grant the master role",
  "Master": "Master",
  "Master & Pemilik": "Master & Owner",
  "Akun master tidak dapat diubah oleh admin lain": "The master account cannot be modified by other admins",
  "Akun master tidak dapat dihapus": "The master account cannot be deleted",
  "Akses Penuh": "Full Access",
  "Kelola Akun": "Manage Account",
  "Akun pemilik toko selalu memiliki akses penuh dan tidak dapat dinonaktifkan atau dihapus dari halaman ini.": "The store owner account always has full access and cannot be deactivated or deleted from this page.",
  "Administrator": "Administrator",
  "Admin & Pemilik": "Admin & Owner",
  "Aktifkan Toko?": "Activate Store?",
  "Akun Anda": "Your Account",
  "Akun Nonaktif": "Inactive Accounts",
  "Anda": "You",
  "Belum ada": "None yet",
  "Berikutnya": "Next",
  "Sebelumnya": "Previous",
  "Cari dan lacak pesanan seluruh toko berdasarkan nomor pesanan, resi, pelanggan, atau toko.": "Search and track orders across all stores by order number, tracking number, customer, or store.",
  "Cari nama, email, telepon, toko": "Search name, email, phone, store",
  "Cari no. pesanan / resi / pelanggan": "Search order no. / tracking / customer",
  "Cari no. pesanan, resi, pelanggan, telepon, toko": "Search order no., tracking, customer, phone, store",
  "Cari toko, pemilik, atau kota": "Search store, owner, or city",
  "Cek resi & pengiriman": "Check tracking & shipments",
  "Coba ubah kata kunci pencarian atau filter.": "Try changing the search keyword or filter.",
  "Coba ubah kata kunci pencarian.": "Try changing the search keyword.",
  "Daftar Semua Pengguna": "All Users List",
  "Daftar Toko": "Store List",
  "Dikirim": "Shipped",
  "Edit Pengguna": "Edit User",
  "Email Pemilik": "Email Owner",
  "Gagal memuat pesanan": "Failed to load orders",
  "Halaman Lacak Publik": "Public Tracking Page",
  "Halaman toko publik akan kembali dapat diakses.": "The public store page will be accessible again.",
  "Halaman toko publik tidak akan dapat diakses saat nonaktif.": "The public store page will not be accessible while inactive.",
  "Halaman {page} dari {pages} • {total} pesanan": "Page {page} of {pages} • {total} orders",
  "Hubungi Pemilik": "Contact Owner",
  "Izin": "Permissions",
  "Kelola Pengguna": "Manage Users",
  "Kelola seluruh akun pemilik toko, pegawai, dan administrator EazZy Apps.": "Manage all store owner, staff, and administrator accounts of EazZy Apps.",
  "Kontak Pemilik": "Owner Contact",
  "Kontak Pemilik (Penanggung Jawab)": "Owner Contact (Person in Charge)",
  "Kontak cepat": "Quick contact",
  "Lacak lintas toko": "Cross-store tracking",
  "Lacak pesanan": "Track orders",
  "Lihat Pesanan Toko": "View Store Orders",
  "Lihat semua": "View all",
  "Manual": "Manual",
  "Menunggu": "Pending",
  "Minimal 8 karakter": "Minimum 8 characters",
  "Nonaktifkan Toko?": "Deactivate Store?",
  "Pantau dan atur status aktif seluruh toko pengguna.": "Monitor and manage the active status of all user stores.",
  "Pantau seluruh toko, pengguna, dan pesanan EazZy Apps.": "Monitor all stores, users, and orders of EazZy Apps.",
  "Pelacakan Pesanan": "Order Tracking",
  "Pengguna akan dapat kembali masuk ke aplikasi.": "The user will be able to sign in to the app again.",
  "Pengguna diperbarui": "User updated",
  "Peran pengguna berhasil diubah": "User role updated successfully",
  "Peran akun sendiri tidak dapat diubah": "You cannot change your own account role",
  "Tidak dapat mengubah peran akun sendiri": "Cannot change your own account role",
  "Ubah peran pengguna. Perubahan langsung diterapkan setelah disimpan.": "Change the user role. Changes take effect immediately after saving.",
  "Pemilik toko tidak dapat diubah menjadi pegawai. Pindahkan atau hapus toko terlebih dahulu.": "A store owner cannot be changed to staff. Transfer or delete the store first.",
  "Akun belum memiliki toko. Buat toko terlebih dahulu sebelum menjadikan akun ini pemilik toko.": "This account has no store yet. Create a store first before making this account a store owner.",
  "Pengguna tidak akan dapat masuk ke aplikasi. Toko dan datanya tetap tersimpan.": "The user will not be able to sign in to the app. The store and its data remain saved.",
  "Pengguna tidak ditemukan": "No users found",
  "Peran & Toko": "Role & Store",
  "Seluruh toko": "All stores",
  "Semua Pengguna": "All Users",
  "Semua Peran": "All Roles",
  "Semua akses": "Full access",
  "Semua pengguna": "All users",
  "Semua peran": "All roles",
  "Semua toko": "All stores",
  "Statistik": "Statistics",
  "Status pesanan dan pengiriman dikelola oleh pemilik toko. Admin hanya memantau dan membantu penelusuran.": "Order and shipment status is managed by the store owner. Admin only monitors and helps with tracking.",
  "Terkirim": "Delivered",
  "Tidak dapat menonaktifkan akun sendiri": "Cannot deactivate your own account",
  "Tidak termasuk pesanan dibatalkan": "Excluding cancelled orders",
  "Toko & Pemilik": "Store & Owner",
  "Toko Nonaktif": "Inactive Store",
  "Toko Offline (Private)": "Offline Store (Private)",
  "Toko sedang offline (private)": "Store is offline (private)",
  "Status Toko": "Store Status",
  "Online • Publik": "Online • Public",
  "Offline • Private": "Offline • Private",
  "Online": "Online",
  "Offline": "Offline",
  "Toko tampil di pencarian produk dan dapat diakses publik melalui halaman toko.": "Store appears in product search and is publicly accessible via the store page.",
  "Toko hanya dapat digunakan secara internal. Tidak muncul di pencarian produk dan halaman toko publik tidak dapat diakses.": "Store is for internal use only. It does not appear in product search and the public store page is inaccessible.",
  "Ubah ke Offline": "Switch to Offline",
  "Ubah ke Online": "Switch to Online",
  "Mode online bersifat publik (dapat dicari di website). Mode offline bersifat private: toko, produk, checkout, dan pelacakan pesanan tidak dapat diakses publik, namun seluruh fitur manajemen internal tetap berjalan.": "Online mode is public (searchable on the website). Offline mode is private: the store, products, checkout, and order tracking are inaccessible to the public, while all internal management features keep working.",
  "Ubah Toko ke Online?": "Switch Store to Online?",
  "Ubah Toko ke Offline?": "Switch Store to Offline?",
  "Toko akan bersifat publik: tampil di pencarian produk dan halaman toko dapat diakses siapa saja.": "The store will be public: it appears in product search and the store page can be accessed by anyone.",
  "Toko akan bersifat private: tidak muncul di pencarian produk dan halaman toko publik, checkout, serta pelacakan pesanan tidak dapat diakses publik. Fitur internal toko tetap berjalan.": "The store will be private: it will not appear in product search, and the public store page, checkout, and order tracking will be inaccessible to the public. Internal store features keep working.",
  "Toko sekarang online (publik)": "Store is now online (public)",
  "Toko sekarang offline (private)": "Store is now offline (private)",
  "Toko online di EazZy Apps.": "Online stores on EazZy Apps.",
  "Toko yang online akan muncul di sini.": "Online stores will appear here.",
  "Total Pendapatan": "Total Revenue",
  "WhatsApp": "WhatsApp",
  "aktif": "active",
  "nonaktif": "inactive",
  "pegawai": "staff",
  "pemilik": "owners",
  "perlu diproses": "need processing",
  "pesanan": "orders",
  "produk": "products",
  "email": "email",
  "store": "store",
  "Generate Toko": "Generate Store",
  "Generate Store ID": "Generate Store ID",
  "Toko untuk {name} berhasil dibuat.": "Store for {name} was created successfully.",
  "Toko baru akan dibuat dan akun ini menjadi pemiliknya.": "A new store will be created and this account will own it.",
  "Akun pegawai akan diubah menjadi pemilik toko setelah toko dibuat.": "The staff account will become a store owner after the store is created.",
  "Dibuat otomatis oleh sistem": "Generated automatically by the system",
  "ID dan slug toko akan digenerate otomatis.": "The store ID and slug will be generated automatically.",
  "Toko Berhasil Dibuat": "Store Created Successfully",
  "ID Toko": "Store ID",
  "Salin ID": "Copy ID",
  "Salin ID Toko": "Copy Store ID",
  "ID toko disalin": "Store ID copied",
  "Link toko disalin": "Store link copied",
  "Salin Link": "Copy Link",
  "Buka Toko": "Open Store",
  "Selesai": "Done",
  "Toko berhasil dibuat": "Store created successfully",
  "Nama toko minimal 2 karakter": "Store name must be at least 2 characters",
  "Pengguna sudah memiliki toko": "User already has a store",
  "Belum punya toko": "No store yet",
  "Akun ini sekarang menjadi pemilik toko dan dapat mengelola toko melalui menu Toko.": "This account now owns the store and can manage it through the Store menu.",
  "Gagal menyalin": "Failed to copy",
  "atau": "or",
  "Masuk dengan Google": "Sign in with Google",
  "Daftar dengan Google": "Sign up with Google",
  "Masuk dengan Google dibatalkan": "Google sign-in was cancelled",
  "Login Google belum dikonfigurasi": "Google sign-in is not configured yet",
  "Login Google gagal. Silakan coba lagi.": "Google sign-in failed. Please try again.",
  "Akun Google Anda tidak aktif.": "Your Google account is inactive.",
  "Email Google belum terverifikasi.": "Google email is not verified.",
  "Sesi login Google kedaluwarsa. Silakan coba lagi.": "Google login session expired. Please try again.",
  "Akun dengan email ini sudah tertaut ke akun Google lain.": "An account with this email is already linked to another Google account.",

  "Rating Tertinggi": "Highest Rating",
  "Rating Terendah": "Lowest Rating",
  "Rating & Ulasan": "Ratings & Reviews",
  "Rating & Ulasan Produk": "Product Ratings & Reviews",
  "Urutkan Ulasan": "Sort Reviews",
  "Ulasan Terbaru": "Newest Reviews",
  "Belum ada rating": "No ratings yet",
  "Belum ada ulasan": "No reviews yet",
  "Jadilah yang pertama memberi rating setelah pesanan selesai.": "Be the first to rate after completing an order.",
  "Pembeli dapat memberi rating setelah pesanan selesai melalui halaman Lacak Pesanan.": "Buyers can rate after completing an order via the Order Tracking page.",
  "Pembeli Terverifikasi": "Verified Buyer",
  "{count} ulasan": "{count} reviews",
  "Rating {rating} dari 5": "Rating {rating} out of 5",
  "Rating {rating} dari 5 ({count} ulasan)": "Rating {rating} out of 5 ({count} reviews)",
  "Rating Produk": "Product Ratings",
  "Pesanan selesai! Beri rating dan ulasan untuk produk yang Anda terima.": "Order completed! Rate and review the products you received.",
  "Beri Rating": "Rate Product",
  "Ubah Rating": "Edit Rating",
  "Belum diberi rating": "Not rated yet",
  "Nilai Produk": "Rate Product",
  "Pilih rating bintang": "Choose star rating",
  "{count} bintang": "{count} stars",
  "{count} dari 5 bintang": "{count} out of 5 stars",
  "Pilih 1 sampai 5 bintang": "Choose 1 to 5 stars",
  "Pilih rating 1 sampai 5 bintang": "Choose a rating from 1 to 5 stars",
  "Ulasan": "Reviews",
  "Ulasan Pembeli": "Buyer Reviews",
  "Kelola rating dan ulasan pembeli untuk produk toko Anda.": "Manage buyer ratings and reviews for your store products.",
  "Lihat rating dan ulasan pembeli untuk produk toko Anda.": "View buyer ratings and reviews for your store's products.",
  "Ulasan pelanggan bersifat permanen dan tidak dapat diubah, dihapus, atau disembunyikan.": "Customer reviews are permanent and cannot be edited, deleted, or hidden.",
  "Ceritakan pengalaman Anda tentang produk ini (opsional)": "Tell us about your experience with this product (optional)",
  "Opsional, maksimal 1000 karakter.": "Optional, up to 1000 characters.",
  "Simpan Rating": "Save Rating",
  "Kirim Rating": "Submit Rating",
  "Rating produk berhasil dikirim": "Product rating submitted",
  "Rating produk berhasil diperbarui": "Product rating updated",
  "Rating": "Rating",
  "Cari ulasan, produk, atau pembeli...": "Search reviews, products, or buyers...",
  "Semua Rating": "All Ratings",
  "Semua Visibilitas": "All Visibility",
  "Tampil": "Visible",
  "Disembunyikan": "Hidden",
  "Tampilkan": "Show",
  "Sembunyikan": "Hide",
  "Tampilkan Ulasan": "Show Review",
  "Sembunyikan Ulasan": "Hide Review",
  "Hapus Ulasan?": "Delete Review?",
  "Ulasan akan dihapus permanen dari toko dan produk.": "The review will be permanently removed from the store and product.",
  "Ulasan berhasil dihapus": "Review deleted",
  "Ulasan ditampilkan kembali di toko": "Review is visible again in the store",
  "Ulasan disembunyikan dari toko": "Review hidden from the store",
  "Visibilitas ulasan diperbarui": "Review visibility updated",
  "Total Ulasan": "Total Reviews",
  "Rata-rata Rating": "Average Rating",
  "Gagal memuat ulasan": "Failed to load reviews",
  "Gagal memuat rating": "Failed to load ratings",
  "ulasan": "reviews",
  "Pembeli": "Buyer",
  "Rata-rata": "Average",
  "Ubah visibilitas ulasan": "Change review visibility",
  "Ulasan pembeli terverifikasi untuk produk ini.": "Verified buyer reviews for this product.",
  "Ulasan Terlama": "Oldest Reviews",
  "Tanpa komentar": "No comment",
  "Coba ubah filter atau kata kunci pencarian.": "Try changing filters or search keywords.",
  "Promo": "Promos",
  "Kelola kode promo, diskon, kuota, dan masa berlaku toko Anda.": "Manage your store promo codes, discounts, quotas, and validity periods.",
  "Kode Promo": "Promo Code",
  "Tambah Promo": "Add Promo",
  "Edit Promo": "Edit Promo",
  "Promo berhasil dibuat": "Promo created successfully",
  "Promo berhasil diperbarui": "Promo updated successfully",
  "Promo diaktifkan": "Promo activated",
  "Promo dinonaktifkan": "Promo deactivated",
  "Promo berhasil dihapus": "Promo deleted",
  "Hapus Promo?": "Delete Promo?",
  "Promo akan dihapus permanen. Pesanan lama tetap menyimpan kode promo.": "The promo will be permanently removed. Existing orders keep the promo code snapshot.",
  "Cari kode atau nama promo...": "Search promo code or name...",
  "Semua Status": "All Statuses",
  "Semua Masa Berlaku": "All Statuses",
  "Segera Berakhir": "Ending Soon",
  "Diskon Terbesar": "Biggest Discount",
  "Kode A-Z": "Code A-Z",
  "Kode Z-A": "Code Z-A",
  "Terbaru": "Newest",
  "Terlama": "Oldest",
  "Kode": "Code",
  "Min. Pembelian": "Min. Purchase",
  "Kuota": "Quota",
  "Tanpa batas": "Unlimited",
  "Periode": "Period",
  "Selalu berlaku": "Always valid",
  "Mulai": "Start",
  "Sampai": "End",
  "Aktifkan": "Activate",
  "Nonaktifkan": "Deactivate",
  "Nama Promo": "Promo Name",
  "Deskripsi": "Description",
  "Tipe Diskon": "Discount Type",
  "Persentase (%)": "Percentage (%)",
  "Nominal Tetap (Rp)": "Fixed Amount (Rp)",
  "Nilai Diskon": "Discount Value",
  "Minimal Pembelian": "Minimum Purchase",
  "Maksimal Diskon": "Maximum Discount",
  "Kuota Penggunaan": "Usage Quota",
  "Berlaku Mulai": "Valid From",
  "Berlaku Sampai": "Valid Until",
  "Kode promo hanya boleh berisi huruf, angka, tanda hubung, atau garis bawah": "Promo code may only contain letters, numbers, hyphens, or underscores",
  "Tanggal berakhir harus sama atau setelah tanggal mulai": "End date must be on or after the start date",
  "Promo aktif": "Active promo",
  "Terjadwal": "Scheduled",
  "Kedaluwarsa": "Expired",
  "Kuota Habis": "Quota Exhausted",
  "Promo tersedia": "Available Promos",
  "Tanpa promo": "No promo",
  "Pilih Promo": "Choose Promo",
  "Pilih promo yang tersedia (opsional).": "Choose an available promo (optional).",
  "Promo berhasil diterapkan": "Promo applied successfully",
  "Gagal memeriksa promo": "Failed to check promo",
  "Potongan Promo": "Promo Discount",
  "Min. belanja": "Min. spend",
  "Berakhir": "Ends",
  "Promo tersedia:": "Available promos:",
  "Total Promo": "Total Promos",
  "Promo Aktif": "Active Promos",
  "Promo Terjadwal": "Scheduled Promos",
  "Promo Kedaluwarsa": "Expired Promos",
  "Promo Nonaktif": "Inactive Promos",
  "Kelola kode promo": "Manage promo codes",
  "Diskon & kuota": "Discounts & quotas",
  "Gagal memuat promo": "Failed to load promos",
  "Gagal menyimpan promo": "Failed to save promo",
  "Promo tidak ditemukan": "Promo not found",
  "Maks. Diskon": "Max. Discount",
  "Berlaku": "Validity",
  "Kode promo": "Promo code",
  "Nama promo": "Promo name",
  "Nama promo minimal 2 karakter": "Promo name must be at least 2 characters",
  "Nilai diskon harus lebih dari 0": "Discount value must be greater than 0",
  "Diskon persentase maksimal 100%": "Percentage discount cannot exceed 100%",
  "Maksimal diskon hanya berlaku untuk promo persentase": "Maximum discount only applies to percentage promos",
  "Minimal pembelian harus 0 atau lebih": "Minimum purchase must be 0 or more",
  "Kuota penggunaan minimal 1": "Usage quota must be at least 1",
  "Opsional, kosongkan tanpa batas": "Optional, leave empty for unlimited",
  "Contoh: HEMAT10": "Example: SAVE10",
  "Tokoh promo": "Promo",
  "Ulasan": "Reviews",
  "Kembali": "Back",
  "Simpan": "Save",
  "Batal": "Cancel",
  "Hapus": "Delete",
  "Edit": "Edit",
  "Ekspor": "Export",
  "Jumlah data": "Total rows",
  "Belum ada promo": "No promos yet",
  "Tambahkan kode promo untuk memberikan potongan harga di toko online.": "Add a promo code to give discounts in your online store.",
  "promo": "promos",
  "Opsional": "Optional",
  "Aktifkan promo": "Activate promo",
  "Promo hanya dapat digunakan pada checkout toko online dan pesanan manual selama aktif, dalam periode, dan kuota masih tersedia.": "Promos can only be used at online store checkout and manual orders while active, within the period, and with quota available.",
  "Urutkan Promo": "Sort Promos",
  "Daftar Promo": "Promo List",
  "Terpakai": "Used",
  "Gagal mengekspor promo": "Failed to export promos",
  "Gunakan kode promo berikut saat checkout untuk mendapatkan potongan harga.": "Use the following promo codes at checkout to get a discount.",
  "Aktif": "Active",
  "Buka chat": "Open chat",
  "Chat": "Chat",
  "Chat Toko": "Store Chat",
  "Chat Platform": "Platform Chat",
  "Ubah": "Edit",
  "Nama": "Name",
  "Nama Anda": "Your name",
  "Kontak (opsional)": "Contact (optional)",
  "Nomor telepon atau email (opsional)": "Phone number or email (optional)",
  "Pesan": "Message",
  "Tulis pesan...": "Write a message...",
  "Kirim": "Send",
  "Mengirim...": "Sending...",
  "Memuat percakapan...": "Loading conversation...",
  "Belum ada pesan": "No messages yet",
  "Mulai percakapan dengan mengirim pesan. Tim kami akan membalas secepatnya.": "Start the conversation by sending a message. Our team will reply as soon as possible.",
  "Anda": "You",
  "Notifikasi baru": "New notification",
  "Pesan dari {name}": "Message from {name}",
  "Gagal memuat chat": "Failed to load chat",
  "Coba Lagi": "Try Again",
  "Pesan wajib diisi": "Message is required",
  "Pesan maksimal 2000 karakter": "Message must be at most 2000 characters",
  "Nama wajib diisi": "Name is required",
  "Pesan terkirim": "Message sent",
  "Gagal mengirim pesan": "Failed to send message",
  "Mengirim sebagai {name}": "Sending as {name}",
  "Chat dengan Toko": "Chat with Store",
  "Chat dengan Platform": "Chat with Platform",
  "Pesanan": "Order",
  "Pesan chat baru": "New chat message",
  "Notifikasi Push": "Push Notifications",
  "Memeriksa status notifikasi...": "Checking notification status...",
  "Memuat...": "Loading...",
  "Notifikasi belum dikonfigurasi pada server.": "Notifications are not configured on the server yet.",
  "Aktifkan Notifikasi": "Enable Notifications",
  "Nonaktifkan Notifikasi": "Disable Notifications",
  "Tidak Didukung": "Not Supported",
  "Browser ini tidak mendukung notifikasi push.": "This browser does not support push notifications.",
  "Notifikasi aktif di perangkat ini.": "Notifications are enabled on this device.",
  "Izin notifikasi diblokir. Aktifkan dari pengaturan browser.": "Notification permission is blocked. Enable it in browser settings.",
  "Aktifkan untuk menerima pesan baru saat aplikasi tertutup.": "Enable to receive new messages when the app is closed.",
  "Memproses...": "Processing...",
  "Notifikasi diaktifkan": "Notifications enabled",
  "Notifikasi dinonaktifkan": "Notifications disabled",
  "Gagal mengatur notifikasi": "Failed to update notification settings",
  "Notifikasi belum dikonfigurasi": "Notifications are not configured yet",
  "Browser tidak mendukung notifikasi": "Browser does not support notifications",
  "Izin notifikasi ditolak": "Notification permission denied",
  "Token notifikasi tidak tersedia": "Notification token unavailable",
  "Browser tidak mendukung service worker": "Browser does not support service workers",
  "Modul Firebase tidak tersedia": "Firebase module unavailable",
  "Gagal memuat modul notifikasi": "Failed to load notification module",
  "Layani pertanyaan pengunjung yang ditujukan ke toko Anda.": "Answer visitor questions directed to your store.",
  "Layani pertanyaan pengunjung yang ditujukan ke platform EazZy Apps.": "Answer visitor questions directed to the EazZy Apps platform.",
  "Pelanggan toko": "Store customers",
  "Pengunjung platform": "Platform visitors",
  "Hanya toko Anda": "Your store only",
  "Admin & master": "Admin & master",
  "Cari percakapan...": "Search conversations...",
  "Semua": "All",
  "Belum dibaca": "Unread",
  "Urutkan": "Sort",
  "Belum ada percakapan": "No conversations yet",
  "Tidak ada percakapan yang cocok": "No matching conversations",
  "Percakapan pengunjung akan muncul di sini.": "Visitor conversations will appear here.",
  "Tanpa kontak": "No contact",
  "Pengunjung": "Visitor",
  "Tim": "Team",
  "{count} pesan": "{count} messages",
  "Terakhir aktif": "Last active",
  "Pilih percakapan": "Select a conversation",
  "Pilih percakapan di sebelah kiri untuk mulai membalas.": "Select a conversation on the left to start replying.",
  "Pilih percakapan platform di sebelah kiri untuk mulai membalas.": "Select a platform conversation on the left to start replying.",
  "Pesan pengunjung akan tampil di sini.": "Visitor messages will appear here.",
  "Balas pesan...": "Reply to message...",
  "Gagal memuat percakapan": "Failed to load conversations",
  "Gagal memuat data": "Failed to load data",
  "Pesan berhasil dikirim": "Message sent successfully",
  "Izin Chat": "Chat Permission",
  "chat toko": "store chat",
  "Aktifkan notifikasi untuk menerima chat dan pesanan penting di perangkat ini.": "Enable notifications to receive chats and important orders on this device.",
  "percakapan": "conversations",
  "Tidak ada saran": "No suggestions",
  "Mencari saran...": "Searching suggestions...",
  "Analitik": "Analytics",
  "Pantau kunjungan, minat produk, dan konversi toko {name}.": "Track visits, product interest, and conversions for {name}.",
  "7 hari terakhir": "Last 7 days",
  "30 hari terakhir": "Last 30 days",
  "90 hari terakhir": "Last 90 days",
  "Kunjungan": "Visits",
  "Dilihat Produk": "Product Views",
  "Konversi": "Conversion",
  "Rata-rata Pesanan": "Avg. Order",
  "Trafik Kunjungan": "Traffic Trend",
  "Sumber Trafik": "Traffic Sources",
  "Produk Terpopuler": "Top Products",
  "Tampilan": "Views",
  "Terjual": "Sold",
  "Belum ada data kunjungan": "No visit data yet",
  "Kunjungan akan tercatat otomatis saat pengunjung membuka halaman toko publik.": "Visits are recorded automatically when visitors open the public store page.",
  "Langsung": "Direct",
  "Pencarian": "Search",
  "Rujukan": "Referral",
  "Internal": "Internal",
  "Template Toko": "Store Template",
  "Pilih template tampilan halaman toko publik.": "Choose the public storefront display template.",
  "Klasik": "Classic",
  "Minimalis": "Minimal",
  "Berani": "Bold",
  "Klasik: tampilan standar EazZy Apps dengan hero gelap dan kartu produk modern.": "Classic: the standard EazZy Apps look with a dark hero and modern product cards.",
  "Minimalis: tampilan bersih dan ringan tanpa bayangan dan efek latar.": "Minimal: a clean, light look without shadows and background effects.",
  "Berani: tampilan kontras dengan aksen warna tegas dan kartu produk tebal.": "Bold: a high-contrast look with strong color accents and thick product cards.",
  "Di Luar Jam": "Outside Hours",
  "Jam Mulai": "Start Time",
  "Jam Selesai": "End Time",
  "Jam Berlaku": "Active Hours",
  "Jam": "Hours",
  "Isi jam mulai dan jam selesai secara bersamaan": "Fill both start and end time together",
  "Jam berakhir harus setelah jam mulai": "End time must be after start time",
  "Promo hanya berlaku pukul {range} WIB": "Promo is only valid between {range} WIB",
  "Opsional, kosongkan untuk berlaku sepanjang hari": "Optional, leave empty to apply all day",
  "Promo hanya dapat digunakan pada checkout toko online dan pesanan manual selama aktif, dalam periode, jam berlaku, dan kuota masih tersedia.": "Promos can only be used at online store checkout and manual orders while active, within the date period, active hours, and remaining quota.",
  "Promo Di Luar Jam": "Outside-Hours Promos",
  "Promo hanya berlaku pada jam tertentu (WIB).": "Promo only applies during specific hours (WIB).",
  "Preferensi Notifikasi": "Notification Preferences",
  "Atur notifikasi chat, pesanan baru, dan suara notifikasi untuk akun Anda.": "Manage chat, new order, and notification sound alerts for your account.",
  "Notifikasi chat baru": "New chat notifications",
  "Tampilkan pemberitahuan saat ada pesan chat masuk.": "Show an alert when a new chat message arrives.",
  "Tidak tersedia untuk peran ini": "Not available for this role",
  "Notifikasi pesanan baru": "New order notifications",
  "Tampilkan pemberitahuan dan suara saat ada pesanan baru masuk.": "Show an alert and sound when a new order comes in.",
  "Suara notifikasi": "Notification sound",
  "Putar suara saat notifikasi chat atau pesanan baru muncul.": "Play a sound when a chat or new order notification appears.",
  "Uji Suara": "Test Sound",
  "Simpan Pengaturan Notifikasi": "Save Notification Settings",
  "Pengaturan notifikasi disimpan": "Notification settings saved",
  "Gagal menyimpan pengaturan notifikasi": "Failed to save notification settings",
  "Suara uji diputar": "Test sound played",
  "Browser tidak mendukung suara notifikasi": "Browser does not support notification sound",
  "Pesanan baru": "New order",
  "Pesanan online baru": "New online order",
  "Pesanan manual baru": "New manual order",
  "{count} pesan chat belum dibaca": "{count} unread chat messages",
  "Notifikasi chat": "Chat notifications",
  "Pengaturan notifikasi chat disimpan": "Chat notification settings saved",
  "Pesan chat baru": "New chat message",
  "Harga Modal (HPP)": "Cost Price (COGS)",
  "HPP": "COGS",
  "Custom HPP": "Custom COGS",
  "Custom HPP hanya dipakai untuk perhitungan laporan (HPP dan laba kotor) dan mengabaikan HPP awal produk.": "Custom COGS is only used for report calculations (COGS and gross profit) and overrides the product's initial COGS.",
  "Komponen Bahan": "Material Components",
  "Tambahkan bahan produksi, jumlah, dan harga satuan.": "Add production materials, quantities, and unit prices.",
  "Tambah Bahan": "Add Material",
  "Bahan / Nama": "Material / Name",
  "Hapus bahan": "Remove material",
  "Total Custom HPP": "Total Custom COGS",
  "Dihitung otomatis dari jumlah × harga bahan.": "Calculated automatically from quantity × material price.",
  "Belum ada bahan. Klik Tambah Bahan untuk menambahkan.": "No materials yet. Click Add Material to add one.",
  "Custom HPP berhasil disimpan": "Custom COGS saved successfully",
  "Gagal memuat Custom HPP": "Failed to load Custom COGS",
  "Gagal menyimpan Custom HPP": "Failed to save Custom COGS",
  "Nama bahan baris {n} wajib diisi": "Material name on row {n} is required",
  "Jumlah bahan baris {n} harus lebih dari 0": "Material quantity on row {n} must be greater than 0",
  "Harga bahan baris {n} tidak valid": "Material price on row {n} is invalid",
  "Omset Kotor": "Gross Revenue",
  "Diskon Promo": "Promo Discount",
  "Omset Bersih": "Net Revenue",
  "Laba Kotor": "Gross Profit",
  "Sebelum diskon promo": "Before promo discount",
  "Potongan promo & diskon": "Promo discounts & discounts",
  "Tidak termasuk ongkir": "Excluding shipping",
  "Harga pokok terjual": "Cost of goods sold",
  "Omset bersih − HPP": "Net revenue − COGS",
  "Otomatis": "Automatic",
  "Promo durasi": "Duration promo",
  "Voucher": "Voucher",
  "Produk tertentu": "Selected products",
  "Semua produk": "All products",
  "Jenis Promo": "Promo Type",
  "Voucher (pakai kode)": "Voucher (requires code)",
  "Durasi (otomatis tanpa kode)": "Duration (automatic, no code)",
  "Promo durasi langsung memotong harga di katalog dan otomatis diterapkan saat checkout.": "Duration promos immediately reduce catalog prices and are applied automatically at checkout.",
  "Cakupan Produk": "Product Scope",
  "Pilih Produk": "Select Products",
  "Promo hanya berlaku untuk produk yang dipilih.": "Promo only applies to the selected products.",
  "Pilih produk...": "Select products...",
  "Promo durasi berlaku otomatis di katalog dan checkout. Promo voucher memerlukan kode saat checkout. Promo hanya berlaku selama aktif, dalam periode, jam berlaku, dan kuota masih tersedia.": "Duration promos apply automatically in the catalog and at checkout. Voucher promos require a code at checkout. Promos only apply while active, within the date period, active hours, and remaining quota.",
  "Pilih minimal satu produk untuk cakupan produk tertentu": "Select at least one product for selected product scope",
  "Promo Otomatis": "Automatic Promo",
  "Tanpa kode voucher": "No voucher code",
  "Pilih voucher yang tersedia (opsional). Promo otomatis toko tetap dihitung.": "Choose an available voucher (optional). The store's automatic promo is still applied.",
  "Opsional; harga pokok produk untuk menghitung laba kotor. Harga coret di katalog mengikuti promo aktif.": "Optional; product cost price for gross profit. Catalog strikethrough price follows active promos.",
  "Centang agar promo berlaku untuk semua produk. Kosongkan untuk memilih produk tertentu.": "Check to apply the promo to all products. Uncheck to select specific products.",
  "Atur Produk": "Manage Products",
  "Atur produk yang mendapat promo": "Manage products that receive the promo",
  "Promo berlaku untuk semua produk": "Promo applies to all products",
  "Atur Produk Promo": "Manage Promo Products",
  "Pilih Semua": "Select All",
  "Kosongkan": "Clear",
  "produk dipilih": "products selected",
  "Tambahkan produk terlebih dahulu.": "Add products first.",
  "Produk promo berhasil diperbarui": "Promo products updated successfully",
  "Hapus Terpilih": "Delete Selected",
  "{n} data dipilih": "{n} items selected",
  "Pilih semua": "Select all",
  "Gagal memuat produk": "Failed to load products",
  "Hapus Produk?": "Delete Product?",
  "Hapus Kategori?": "Delete Category?",
  "{n} produk akan dihapus dari katalog.": "{n} products will be removed from the catalog.",
  "{n} kategori akan dihapus. Produk dalam kategori ini tidak ikut terhapus.": "{n} categories will be deleted. Products in these categories will not be deleted.",
  "{n} promo akan dihapus permanen. Pesanan lama tetap menyimpan kode promo.": "{n} promos will be permanently deleted. Old orders will keep the promo code.",
  "{n} ulasan akan dihapus permanen dari toko dan produk.": "{n} reviews will be permanently deleted from the store and products.",
  "{n} metode pembayaran akan dihapus dan tidak tersedia lagi saat checkout. Pesanan lama tetap menyimpan instruksi pembayaran sebelumnya.": "{n} payment methods will be deleted and no longer available at checkout. Old orders will keep the previous payment instructions.",
  "{n} FAQ akan dihapus dari halaman toko publik.": "{n} FAQs will be deleted from the public store page.",
  "{n} pegawai akan dihapus permanen dan tidak dapat masuk lagi.": "{n} staff members will be permanently deleted and can no longer sign in.",
  "{n} pengguna akan dihapus permanen beserta toko dan seluruh data terkait milik pemilik toko. Tindakan ini tidak dapat dibatalkan.": "{n} users will be permanently deleted along with their stores and all related data owned by store owners. This action cannot be undone.",
  "Jenis Produk": "Product Type",
  "Fisik": "Physical",
  "Non-fisik": "Non-physical",
  "Produk fisik dikirim melalui kurir dan alamat pengiriman diwajibkan saat checkout.": "Physical products are shipped by courier and a shipping address is required at checkout.",
  "Produk non-fisik tidak memerlukan pengiriman. Ongkir diabaikan dan informasi produk dikirim ke pembeli setelah pembayaran terverifikasi.": "Non-physical products do not require shipping. Shipping cost is ignored and product information is delivered to the buyer after payment is verified.",
  "Informasi untuk Pembeli": "Information for Buyer",
  "Opsional. Isi link download (http/https) atau keterangan seperti jadwal, lokasi, instruksi, kode voucher, atau kontak. Hanya terlihat pembeli setelah pembayaran terverifikasi.": "Optional. Enter a download link (http/https) or details such as schedule, location, instructions, voucher code, or contact. Only visible to the buyer after payment is verified.",
  "Pre-order": "Pre-order",
  "Aktifkan pre-order": "Enable pre-order",
  "Produk pre-order tetap bisa dipesan meski stok kosong. Stok tidak dikurangi saat pesanan dibuat.": "Pre-order products can be ordered even when stock is empty. Stock is not reduced when an order is created.",
  "Estimasi pengerjaan (hari)": "Estimated processing time (days)",
  "Estimasi pengerjaan": "Estimated processing time",
  "Minimal 1 hari, maksimal 30 hari.": "Minimum 1 day, maximum 30 days.",
  "Estimasi lebih dari 14 hari. Pastikan pembeli mendapat informasi yang jelas.": "Estimate is more than 14 days. Make sure buyers are clearly informed.",
  "Catatan pre-order (opsional)": "Pre-order note (optional)",
  "Contoh: produksi dimulai setelah pembayaran terkonfirmasi.": "Example: production starts after payment is confirmed.",
  "Jumlah hari pre-order harus antara 1 dan 30.": "Pre-order days must be between 1 and 30.",
  "Estimasi {days} hari": "Estimated {days} days",
  "hari": "days",
  "Pre-order • {days} hari": "Pre-order • {days} days",
  "Pre-order {days} hari": "Pre-order {days} days",
  "Diproses / Produksi": "Processing / Production",
  "Perkiraan selesai": "Estimated ready",
  "Siap sekitar {date}": "Ready around {date}",
  "Catatan pre-order": "Pre-order note",
  "Informasi Pembeli": "Buyer Information",
  "Produk non-fisik (tanpa pengiriman)": "Non-physical product (no shipping)",
  "Pesanan non-fisik tidak memerlukan pengiriman.": "Non-physical orders do not require shipping.",
  "Buka Link": "Open Link",
  "Informasi produk akan tersedia setelah pembayaran dikonfirmasi.": "Product information will be available after payment is confirmed.",
  "Informasi non-fisik": "Non-physical information",
  "Alamat pengiriman tidak diperlukan untuk produk non-fisik.": "Shipping address is not required for non-physical products.",
  "Estimasi pre-order": "Pre-order estimate",
  "Estimasi pre-order: {days} hari": "Pre-order estimate: {days} days",
  "Pre-order • Estimasi {days} hari": "Pre-order • Estimated {days} days",
  "Tanpa pengiriman (produk non-fisik)": "No shipping (non-physical product)",
  "Pre-order • {days} hari (paling lama)": "Pre-order • {days} days (longest)",
  "Informasi untuk Pembeli maksimal 2000 karakter": "Buyer information must be at most 2000 characters",
  "Contoh: https://drive.google.com/... atau jadwal, lokasi, instruksi, kode voucher, kontak": "Example: https://drive.google.com/... or schedule, location, instructions, voucher code, contact",
  "Status server": "Server status",
  "Memeriksa...": "Checking...",
  "Lancar": "Smooth",
  "Sedang": "Moderate",
  "Sibuk": "Busy",
  "Status server: Memeriksa...": "Server status: Checking...",
  "Status server: Lancar. Diperbarui otomatis setiap 30 detik.": "Server status: Smooth. Refreshed automatically every 30 seconds.",
  "Status server: Sedang. Diperbarui otomatis setiap 30 detik.": "Server status: Moderate. Refreshed automatically every 30 seconds.",
  "Status server: Sibuk atau tidak merespons. Diperbarui otomatis setiap 30 detik.": "Server status: Busy or not responding. Refreshed automatically every 30 seconds.",
  "Akses Nginx": "Nginx Access",
  "Aktivitas normal": "Normal activity",
  "Aplikasi": "Application",
  "Aplikasi (systemd)": "Application (systemd)",
  "Batas baris": "Row limit",
  "Belum ada log": "No logs yet",
  "Cari": "Search",
  "Cari pesan, path, IP, atau status...": "Search message, path, IP, or status...",
  "Daftar log": "Log list",
  "Debug": "Debug",
  "Dijeda": "Paused",
  "Diperbarui": "Updated",
  "Diperbarui otomatis setiap 15 detik. Berhenti saat tab tidak aktif.": "Refreshed automatically every 15 seconds. Pauses when the tab is inactive.",
  "Error": "Error",
  "Error Nginx": "Nginx Errors",
  "Gagal memuat log": "Failed to load logs",
  "Gagal menyalin log": "Failed to copy log",
  "HTTP 4xx & peringatan": "HTTP 4xx & warnings",
  "Info": "Info",
  "Jeda": "Pause",
  "Lanjutkan": "Resume",
  "Level": "Level",
  "Log aplikasi": "Application logs",
  "Log disalin": "Log copied",
  "Memuat log...": "Loading logs...",
  "Monitor Log": "Log Monitor",
  "Muat Ulang": "Reload",
  "Pantau log aplikasi dan Nginx secara langsung. Halaman ini hanya dapat diakses oleh akun master.": "Monitor application and Nginx logs live. This page is accessible only to master accounts.",
  "Salin": "Copy",
  "Semua Level": "All Levels",
  "Semua Sumber": "All Sources",
  "Sesuai filter aktif": "Matching active filters",
  "Sumber tidak tersedia": "Source unavailable",
  "Tidak ada entri log yang cocok dengan filter.": "No log entries match the filter.",
  "Tingkat keparahan error": "Error severity",
  "Total Entri": "Total Entries",
  "OK": "OK",
  "Gagal": "Failed",
  "Cek Kesehatan": "Check Health",
  "Cek Kesehatan Environment": "Environment Health Check",
  "Menjalankan pengecekan environment...": "Running environment check...",
  "Log pengecekan environment": "Environment check log",
  "Pengecekan dijalankan manual sekali jalan dan tidak disimpan di server.": "The check runs manually once on demand and is not stored on the server.",
  "Salin Log": "Copy Log",
  "Simpan Log": "Save Log",
  "Pengecekan selesai": "Check complete",
  "Pengecekan selesai dengan peringatan": "Check complete with warnings",
  "Pengecekan menemukan kegagalan": "Check found failures",
  "Pengecekan gagal": "Check failed",
  "Gagal menghubungi API": "Failed to reach API",
  "API tidak merespons": "API is not responding",
  "Gagal menyimpan log": "Failed to save log",
  "Alasan Retur": "Return Reason",
  "Analisis penjualan, laba bersih, retur, pengeluaran, dan kondisi stok toko.": "Analyze sales, net profit, returns, expenses, and store stock condition.",
  "Beban Operasional": "Operating Expenses",
  "Beban operasional periode ini": "Operating expenses for this period",
  "Belum ada data retur": "No return data yet",
  "Belum ada pengeluaran": "No expenses yet",
  "Belum ada pesanan yang dapat diretur": "No orders available for return",
  "Belum ada retur": "No returns yet",
  "Biaya pengiriman retur": "Return shipping cost",
  "Cari keterangan...": "Search description...",
  "Cari nomor pesanan atau pelanggan...": "Search order number or customer...",
  "Catat beban operasional toko untuk menghitung laba bersih secara akurat.": "Record store operating expenses to calculate net profit accurately.",
  "Catat pengeluaran operasional toko agar laba bersih lebih akurat.": "Record store operating expenses for a more accurate net profit.",
  "Coba ubah kata kunci atau filter tanggal.": "Try changing the keyword or date filter.",
  "Contoh: Barang rusak": "Example: Damaged item",
  "Contoh: Pembelian kemasan": "Example: Packaging purchase",
  "Daftar Pengeluaran": "Expense List",
  "Daftar Retur": "Return List",
  "Data Pengeluaran": "Expense Data",
  "Data Retur": "Return Data",
  "Dibeli": "Purchased",
  "Edit Pengeluaran": "Edit Expense",
  "Edit Retur": "Edit Return",
  "Gagal memuat data laporan": "Failed to load report data",
  "Gagal memuat data retur pesanan": "Failed to load order return data",
  "Gagal memuat pengeluaran": "Failed to load expenses",
  "Gagal memuat retur": "Failed to load returns",
  "Gagal mengekspor pengeluaran": "Failed to export expenses",
  "Gagal mengekspor retur": "Failed to export returns",
  "HPP Bersih": "Net COGS",
  "HPP Penjualan": "Sales COGS",
  "HPP Retur Layak Jual": "Sellable Return COGS",
  "Hapus Pengeluaran?": "Delete Expense?",
  "Hapus Retur?": "Delete Return?",
  "Harga Satuan": "Unit Price",
  "Isi qty 0 untuk item yang tidak diretur.": "Enter qty 0 for items not returned.",
  "Item Retur": "Return Items",
  "Jumlah Catatan": "Record Count",
  "Jumlah Retur": "Return Count",
  "Jumlah retur melebihi sisa yang dapat diretur": "Return quantity exceeds the remaining returnable quantity",
  "Kelola Pengeluaran": "Manage Expenses",
  "Kelola Retur": "Manage Returns",
  "Kelola pengembalian barang, refund pelanggan, dan kondisi barang retur.": "Manage returned items, customer refunds, and return item conditions.",
  "Kondisi": "Condition",
  "Kondisi Barang": "Item Condition",
  "Laba Bersih": "Net Profit",
  "Laba kotor − total pengeluaran": "Gross profit − total expenses",
  "Lengkapi data pengeluaran dengan benar": "Complete the expense data correctly",
  "Nominal dikembalikan ke pembeli": "Amount refunded to buyer",
  "Omset bersih − retur & refund": "Net revenue − returns & refunds",
  "Ongkir": "Shipping",
  "Ongkir Retur": "Return Shipping",
  "Pengeluaran": "Expenses",
  "Pengeluaran \"{description}\" sebesar {amount} akan dihapus permanen.": "Expense \"{description}\" of {amount} will be permanently deleted.",
  "Pengeluaran Terbaru": "Recent Expenses",
  "Pengeluaran berhasil dicatat": "Expense recorded successfully",
  "Pengeluaran berhasil dihapus": "Expense deleted successfully",
  "Pengeluaran berhasil diperbarui": "Expense updated successfully",
  "Penjualan Bersih": "Net Sales",
  "Penjualan bersih − HPP bersih": "Net sales − net COGS",
  "Pesanan ini tidak memiliki item.": "This order has no items.",
  "Pilih minimal satu item untuk diretur": "Select at least one item to return",
  "Qty Retur": "Return Qty",
  "Rata-rata / Catatan": "Average / Record",
  "Rata-rata nominal": "Average amount",
  "Refund": "Refund",
  "Refund + ongkir retur": "Refund + return shipping",
  "Refund Pelanggan": "Customer Refund",
  "Retur": "Returns",
  "Retur & Refund": "Returns & Refunds",
  "Retur Terbaru": "Recent Returns",
  "Retur berhasil dicatat": "Return recorded successfully",
  "Retur berhasil dihapus": "Return deleted successfully",
  "Retur berhasil diperbarui": "Return updated successfully",
  "Retur dari pesanan yang dikembalikan pembeli akan muncul di sini.": "Returns from orders sent back by buyers will appear here.",
  "Retur pesanan {order} akan dihapus permanen. Stok barang layak jual yang sebelumnya dikembalikan akan dikurangi kembali.": "Return for order {order} will be permanently deleted. Stock for previously restocked sellable items will be reduced again.",
  "Retur terbaru periode ini": "Latest returns this period",
  "Rincian Perhitungan Laba": "Profit Calculation Details",
  "Saran refund sesuai harga item": "Suggested refund based on item prices",
  "Semua data": "All data",
  "Sisa retur": "Returnable Remaining",
  "Tambah Pengeluaran": "Add Expense",
  "Tambah Retur": "Add Return",
  "Tanggal Retur": "Return Date",
  "Tanggal pengeluaran": "Expense date",
  "Tanggal retur wajib diisi": "Return date is required",
  "Total Pengeluaran": "Total Expenses",
  "Total Refund": "Total Refund",
  "Total Retur": "Total Returns",
  "Total dihitung otomatis dari jumlah × harga satuan.": "Total is calculated automatically from quantity × unit price.",
  "Transaksi pengeluaran": "Expense transactions",
  "Transaksi retur tercatat": "Recorded return transactions",
  "pengeluaran": "expenses",
  "retur": "returns",
  "Layak Jual": "Sellable",
  "Rusak": "Damaged",
  "Hilang": "Lost",
  "Donasi": "Donation",
  "Donasi — EazZy Apps": "Donation — EazZy Apps",
  "Dukung EazZy Apps melalui Saweria, Trakteer, PayPal, atau GitHub Sponsors. Setiap donasi membantu kami menjaga produk gratis, terbuka, dan bermanfaat untuk UMKM.": "Support EazZy Apps via Saweria, Trakteer, PayPal, or GitHub Sponsors. Every donation helps us keep our products free, open, and useful for small businesses.",
  "EazZy Apps • Dukungan & Donasi": "EazZy Apps • Support & Donation",
  "Dukung karya yang bermanfaat. Setiap donasi — sekecil apa pun — membantu kami terus membangun produk gratis yang berkualitas, terbuka, dan bermanfaat untuk banyak orang. Tanpa dukungan Anda, inovasi ini tidak bisa berjalan.": "Support meaningful work. Every donation — no matter how small — helps us keep building quality, open, and useful free products for everyone. Without your support, this innovation cannot continue.",
  "Pilih Metode Donasi": "Choose a Donation Method",
  "Jadi Mitra Sponsor": "Become a Sponsor Partner",
  "Produk Gratis": "Free Products",
  "Open Source": "Open Source",
  "Komunitas Global": "Global Community",
  "Dampak Donasi": "Donation Impact",
  "Setiap Kontribusi Berarti": "Every Contribution Matters",
  "Dukungan Anda membantu kami terus menghadirkan produk digital gratis yang berkualitas, terbuka, dan bermanfaat untuk banyak orang.": "Your support helps us keep delivering quality, open, and useful free digital products for everyone.",
  "Produk Gratis & Terbuka": "Free & Open Products",
  "Membantu menjaga EazZy UI, EazZy Apps, dan produk digital lain tetap gratis, terbuka, dan dapat digunakan siapa saja.": "Helps keep EazZy UI, EazZy Apps, and other digital products free, open, and available for anyone to use.",
  "Inovasi Berkelanjutan": "Sustainable Innovation",
  "Mendukung pengembangan fitur, perbaikan, dan pembaruan agar produk terus relevan dan berkualitas.": "Supports feature development, improvements, and updates so our products stay relevant and high quality.",
  "Menjaga semangat berbagi pengetahuan dan menghadirkan solusi digital yang bermanfaat untuk komunitas pengembang.": "Keeps the spirit of sharing knowledge alive and delivers useful digital solutions for the developer community.",
  "Pilih Platform": "Choose a Platform",
  "Donasi Lewat Platform Favorit Anda": "Donate via Your Favorite Platform",
  "Pilih platform donasi yang paling nyaman untuk Anda. Setiap kontribusi membantu kami terus menghadirkan produk digital gratis yang berkualitas.": "Choose the donation platform that is most convenient for you. Every contribution helps us keep delivering quality free digital products.",
  "Saweria": "Saweria",
  "Dukung melalui platform donasi online Saweria dengan proses mudah dan cepat.": "Support us through Saweria, an online donation platform with a quick and easy process.",
  "Dukung via Saweria": "Support via Saweria",
  "Trakteer": "Trakteer",
  "Traktir kreator di Trakteer untuk mendukung pengembangan produk gratis.": "Treat the creator on Trakteer to support the development of free products.",
  "Traktir di Trakteer": "Support on Trakteer",
  "PayPal": "PayPal",
  "Donasi juga dapat dikirimkan melalui PayPal ke alamat email atau tautan berikut:": "Donations can also be sent via PayPal using the following email address or link:",
  "Email:": "Email:",
  "Tautan:": "Link:",
  "Buka PayPal": "Open PayPal",
  "GitHub Sponsors": "GitHub Sponsors",
  "Dukung karya open source melalui GitHub Sponsors dengan dukungan bulanan atau nominal bebas.": "Support open source work through GitHub Sponsors with monthly or custom one-time contributions.",
  "Dukung via GitHub Sponsors": "Support via GitHub Sponsors",
  "Jadi Bagian dari Perjalanan": "Be Part of the Journey",
  "Siap Menjadi Mitra Sponsor Kami?": "Ready to Become Our Sponsor Partner?",
  "Hubungi kami untuk mendiskusikan kemitraan permanen, atau dukung misi kami melalui donasi.": "Contact us to discuss a permanent partnership, or support our mission through a donation.",
  "Hubungi Kami": "Contact Us",
  "Dukung via Donasi": "Support via Donation",
};

export function t(text, vars = {}) {
  let out = state.lang === "en" ? (EN[text] || text) : text;
  for (const [k, v] of Object.entries(vars)) out = out.replaceAll(`{${k}}`, v);
  return out;
}

export function statusLabel(status) {
  const map = {
    pending: "Menunggu",
    confirmed: "Dikonfirmasi",
    processing: "Diproses",
    shipped: "Dikirim",
    completed: "Selesai",
    cancelled: "Dibatalkan",
  };
  return t(map[status] || status);
}

export function orderHasPreorder(order) {
  if (!order) return false;
  if (order.has_preorder) return true;
  return (order.items || []).some((it) => Boolean(it && it.is_preorder));
}

export function orderHasPhysicalItems(order) {
  if (!order) return true;
  if (order.has_physical_items === false) return false;
  if (Array.isArray(order.items) && order.items.length) {
    return order.items.some((it) => !it || it.is_physical !== false);
  }
  return true;
}

export function orderStatusLabel(status, order) {
  if (status === "processing" && orderHasPreorder(order)) return t("Diproses / Produksi");
  return statusLabel(status);
}

export function orderStatusBadge(status, order) {
  const cls = { pending: "warning", confirmed: "info", processing: "info", shipped: "primary", completed: "success", cancelled: "danger" }[status] || "neutral";
  return `<span class="badge badge-${cls}">${esc(orderStatusLabel(status, order))}</span>`;
}

export function isSafeHttpUrl(value) {
  const text = String(value || "").trim();
  if (!/^https?:\/\//i.test(text)) return false;
  if (/\s/.test(text)) return false;
  try {
    const url = new URL(text);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

export function nonPhysicalInfoHtml(info) {
  const text = String(info || "").trim();
  if (!text) return "";
  if (!/[\r\n]/.test(text) && isSafeHttpUrl(text)) {
    return `<div class="ez-np-info"><a class="btn btn-primary btn-sm" href="${esc(text)}" target="_blank" rel="noopener noreferrer">${icon("external-link")} ${esc(t("Buka Link"))}</a><div class="small muted ez-np-info-url">${esc(text)}</div></div>`;
  }
  return `<div class="ez-np-info ez-np-info-text">${esc(text)}</div>`;
}

export function maxPreorderDays(items) {
  return (items || []).reduce((max, it) => {
    if (!it || !it.is_preorder) return max;
    return Math.max(max, Number(it.preorder_days || 7));
  }, 0);
}

export function paymentLabel(status) {
  const map = { unpaid: "Belum Bayar", paid: "Lunas", refunded: "Dikembalikan" };
  return t(map[status] || status);
}

export function paymentMethodTypeLabel(type) {
  const map = {
    bank_transfer: "Transfer Bank",
    qris: "QRIS",
    ewallet: "Dompet Digital",
    cod: "Bayar di Tempat (COD)",
    other: "Lainnya",
  };
  return t(map[type] || type || "-");
}

export function shipmentLabel(status) {
  const map = {
    pending: "Menunggu",
    picked_up: "Dijemput",
    in_transit: "Dalam Perjalanan",
    out_for_delivery: "Sedang Diantar",
    delivered: "Terkirim",
    returned: "Dikembalikan",
  };
  return t(map[status] || status);
}

export function isAdminRole(role) {
  return role === "admin" || role === "master";
}

export function roleLabel(role) {
  const map = { master: "Master", admin: "Administrator", owner: "Pemilik Toko", staff: "Pegawai" };
  return t(map[role] || role);
}

export function esc(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

export function rupiah(value) {
  const n = Number(value || 0);
  return new Intl.NumberFormat(state.lang === "en" ? "en-US" : "id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(n);
}

export function formatRupiahInput(value) {
  const digits = String(value ?? "").replace(/[^\d]/g, "");
  if (!digits) return "";
  return Number.parseInt(digits, 10).toLocaleString("id-ID");
}

export function parseRupiah(value) {
  const digits = String(value ?? "").replace(/[^\d]/g, "");
  if (!digits) return null;
  return Number.parseInt(digits, 10);
}

export function dt(value) {
  const L = window.luxon;
  if (!L || !L.DateTime || value === null || value === undefined || value === "") return null;
  if (L.DateTime.isDateTime(value)) return value;
  let parsed = null;
  if (value instanceof Date) parsed = L.DateTime.fromJSDate(value);
  else if (typeof value === "number") parsed = L.DateTime.fromMillis(value);
  else {
    const s = String(value);
    parsed = L.DateTime.fromISO(s);
    if (!parsed.isValid) parsed = L.DateTime.fromSQL(s);
    if (!parsed.isValid) parsed = L.DateTime.fromJSDate(new Date(s));
  }
  return parsed && parsed.isValid ? parsed : null;
}

export function formatFileSize(bytes) {
  const n = Number(bytes) || 0;
  if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(n >= 10 * 1024 * 1024 ? 0 : 1)} MB`;
  if (n >= 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;
  return `${Math.max(0, Math.round(n))} B`;
}

export function formatDate(value, withTime = false) {
  if (!value) return "-";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "-";
  const locale = state.lang === "en" ? "en-US" : "id-ID";
  const L = window.luxon;
  if (L && L.DateTime) {
    const parsed = L.DateTime.fromJSDate(d).setLocale(locale);
    if (parsed.isValid) {
      try {
        return parsed.toLocaleString(withTime
          ? { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }
          : { day: "2-digit", month: "short", year: "numeric" });
      } catch {}
    }
  }
  return new Intl.DateTimeFormat(locale, {
    day: "2-digit",
    month: "short",
    year: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
  }).format(d);
}

export function initials(name) {
  return String(name || "?").trim().split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase() || "").join("") || "?";
}

export function ratingStars(rating = 0, count = null, { showEmpty = false } = {}) {
  const avg = Math.max(0, Math.min(5, Number(rating || 0)));
  const pct = Math.round((avg / 5) * 100);
  const hasCount = count !== null && count !== undefined;
  const countNum = hasCount ? Number(count) : 0;
  const label = hasCount && countNum <= 0
    ? "Belum ada rating"
    : countNum > 0
      ? `Rating ${avg.toFixed(1)} dari 5 (${countNum} ulasan)`
      : `Rating ${avg.toFixed(1)} dari 5`;
  const valueHtml = countNum > 0
    ? `<span class="rating-value">${avg.toFixed(1)}</span><span class="rating-count">(${countNum})</span>`
    : (hasCount && showEmpty ? `<span class="rating-empty">${esc(t("Belum ada rating"))}</span>` : "");
  return `<span class="rating-inline"><span class="rating-stars" role="img" aria-label="${esc(t(label, { rating: avg.toFixed(1), count: countNum }))}"><span class="rating-stars-base" aria-hidden="true">★★★★★</span><span class="rating-stars-fill" style="width:${pct}%" aria-hidden="true">★★★★★</span></span>${valueHtml}</span>`;
}

export function renderIcons(root = document) {
  if (window.lucide && typeof window.lucide.createIcons === "function") {
    try { window.lucide.createIcons({ root }); } catch { window.lucide.createIcons(); }
  }
}

export function icon(name, cls = "") {
  return `<i data-lucide="${esc(name)}" class="${esc(cls)}" aria-hidden="true"></i>`;
}

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

export async function api(path, options = {}) {
  if (window.NProgress) window.NProgress.start();
  const opts = { credentials: "same-origin", ...options, headers: { ...(options.headers || {}) } };
  if (opts.body && !(opts.body instanceof FormData) && typeof opts.body !== "string") {
    opts.headers["Content-Type"] = "application/json";
    opts.body = JSON.stringify(opts.body);
  }
  try {
    const res = await fetch(`/api${path}`, opts);
    let data = null;
    const ctype = res.headers.get("content-type") || "";
    if (ctype.includes("application/json")) data = await res.json();
    else if (res.status !== 204) data = await res.text();
    if (!res.ok) {
      const detail = data && typeof data === "object" ? data.detail : null;
      let msg = typeof detail === "string" ? detail : null;
      if (Array.isArray(detail)) msg = detail.map((d) => d.msg || JSON.stringify(d)).join(", ");
      if (!msg) msg = `HTTP ${res.status}`;
      if (res.status === 401 && !path.startsWith("/auth/")) {
        state.user = null;
        state.store = null;
        if (location.pathname.startsWith("/app")) {
          toast(t("Sesi Anda telah berakhir. Silakan masuk kembali."), "error", 5000);
          navigate(`/masuk?next=${encodeURIComponent(location.pathname)}`);
        }
      }
      throw new ApiError(msg, res.status);
    }
    return data;
  } finally {
    if (window.NProgress) window.NProgress.done();
  }
}

const BUSINESS_CATEGORY_FALLBACK = [
  "Kuliner & F&B",
  "Sembako & Kelontong",
  "Fashion & Aksesoris",
  "Kecantikan & Perawatan Diri",
  "Kesehatan & Herbal",
  "Elektronik & Gadget",
  "Rumah Tangga & Furnitur",
  "Bayi & Anak",
  "Olahraga & Outdoor",
  "Hobi, Buku & Koleksi",
  "Kerajinan & Souvenir",
  "Otomotif & Aksesoris",
  "Pertanian & Bahan Baku",
  "Hewan & Pet Shop",
  "Percetakan & Fotografi",
  "Grosir & B2B",
  "Jasa",
  "Digital & Kreatif",
  "Properti & Sewa",
  "Lainnya",
];

let businessCategoriesCache = null;
let businessCategoriesPromise = null;

export async function loadBusinessCategories() {
  if (businessCategoriesCache) return businessCategoriesCache;
  if (!businessCategoriesPromise) {
    businessCategoriesPromise = api("/public/business-categories")
      .then((res) => (Array.isArray(res?.categories) ? res.categories : []).filter((c) => c && c.name))
      .catch(() => [])
      .finally(() => { businessCategoriesPromise = null; });
  }
  const list = await businessCategoriesPromise;
  if (list.length) businessCategoriesCache = list;
  return list.length
    ? list
    : BUSINESS_CATEGORY_FALLBACK.map((name) => ({ name, slug: "", product_categories: [] }));
}

export function navigate(path, { replace = false } = {}) {
  if (replace) history.replaceState({}, "", path);
  else history.pushState({}, "", path);
  window.dispatchEvent(new PopStateEvent("popstate"));
  window.scrollTo({ top: 0, behavior: "instant" });
}

export function scrollToHash(hash = location.hash, { behavior = "smooth" } = {}) {
  let id = String(hash || "").replace(/^#/, "");
  if (!id) return;
  try { id = decodeURIComponent(id); } catch {}
  let attempts = 0;
  const run = () => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior, block: "start" });
      return;
    }
    if (attempts++ < 12) setTimeout(run, 50);
  };
  requestAnimationFrame(run);
}

export function captureCleanup(fn) {
  state.cleanup.push(fn);
}

export function runCleanup() {
  while (state.cleanup.length) {
    const fn = state.cleanup.pop();
    try { fn(); } catch {}
  }
  for (const ts of [...tomSelectInstances]) {
    try { ts?.destroy?.(); } catch {}
  }
  tomSelectInstances.clear();
  for (const msnry of [...activeMasonry]) {
    try { msnry.destroy(); } catch {}
  }
  activeMasonry.clear();
}

export function initTheme() {
  const stored = localStorage.getItem("eaz-theme");
  const sys = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  applyTheme(stored || sys);
}

export function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  localStorage.setItem("eaz-theme", theme);
}

export function toggleTheme() {
  const current = document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
  const next = current === "dark" ? "light" : "dark";
  applyTheme(next);
  return next;
}

export function setLang(lang) {
  state.lang = lang === "en" ? "en" : "id";
  localStorage.setItem("eaz-lang", state.lang);
  document.documentElement.lang = state.lang;
  window.dispatchEvent(new CustomEvent("eaz:languagechange"));
}

export function themeButton() {
  return `<button type="button" class="ez-header__icon-btn" data-theme-toggle aria-label="${t("Ganti tema")}" title="${t("Ganti tema")}">
    <i data-lucide="moon" class="ez-header__icon ez-theme-icon ez-theme-icon--moon" aria-hidden="true"></i>
    <i data-lucide="sun" class="ez-header__icon ez-theme-icon ez-theme-icon--sun" aria-hidden="true"></i>
  </button>`;
}

export function langSwitch() {
  return `<div class="ez-header__lang" role="group" aria-label="${t("Pilih bahasa")}">
    <i data-lucide="languages" class="ez-header__lang-icon" aria-hidden="true"></i>
    <button type="button" class="ez-header__lang-btn" data-lang="id" lang="id" aria-pressed="${state.lang === "id" ? "true" : "false"}" aria-label="Bahasa Indonesia" title="Bahasa Indonesia">ID</button>
    <button type="button" class="ez-header__lang-btn" data-lang="en" lang="en" aria-pressed="${state.lang === "en" ? "true" : "false"}" aria-label="English" title="English">EN</button>
  </div>`;
}

/* Live monitor status server (header) */
let serverStatusValue = "checking";
let serverStatusTimer = null;
let serverStatusInFlight = false;
let serverStatusCheckedAt = 0;
let serverStatusListenersBound = false;

export function serverStatusBadge() {
  const label = t("Memeriksa...");
  return `<span class="ez-server-status" data-server-status="checking" role="status" aria-live="polite" aria-label="${esc(`${t("Status server")}: ${label}`)}" data-ez-tip="${esc(t("Status server: Memeriksa..."))}">
    ${icon("activity", "ez-server-status__icon")}
    <span class="ez-server-status__dot" aria-hidden="true"></span>
    <span class="ez-server-status__label">${esc(label)}</span>
  </span>`;
}

function applyServerStatus(status) {
  const norm = status === "lancar" || status === "sedang" || status === "sibuk" ? status : "sibuk";
  serverStatusValue = norm;
  const labels = { lancar: "Lancar", sedang: "Sedang", sibuk: "Sibuk" };
  const tips = {
    lancar: "Status server: Lancar. Diperbarui otomatis setiap 30 detik.",
    sedang: "Status server: Sedang. Diperbarui otomatis setiap 30 detik.",
    sibuk: "Status server: Sibuk atau tidak merespons. Diperbarui otomatis setiap 30 detik.",
  };
  const label = t(labels[norm]);
  const tip = t(tips[norm]);
  document.querySelectorAll("[data-server-status]").forEach((el) => {
    el.dataset.serverStatus = norm;
    el.setAttribute("aria-label", `${t("Status server")}: ${label}`);
    el.setAttribute("data-ez-tip", tip);
    const labelEl = el.querySelector(".ez-server-status__label");
    if (labelEl) labelEl.textContent = label;
  });
}

async function refreshServerStatus() {
  if (serverStatusInFlight) return;
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    applyServerStatus("sibuk");
    serverStatusCheckedAt = Date.now();
    return;
  }
  serverStatusInFlight = true;
  const ctrl = new AbortController();
  const timeout = setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await fetch("/api/health", {
      headers: { Accept: "application/json" },
      cache: "no-store",
      credentials: "omit",
      signal: ctrl.signal,
    });
    let data = null;
    try { data = await res.json(); } catch {}
    const status = res.ok && data && ["lancar", "sedang", "sibuk"].includes(data.server_status)
      ? data.server_status
      : "sibuk";
    applyServerStatus(status);
  } catch {
    applyServerStatus("sibuk");
  } finally {
    clearTimeout(timeout);
    serverStatusInFlight = false;
    serverStatusCheckedAt = Date.now();
  }
}

export function initServerStatusMonitor() {
  if (serverStatusValue !== "checking") applyServerStatus(serverStatusValue);
  if (!serverStatusListenersBound) {
    serverStatusListenersBound = true;
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible" && Date.now() - serverStatusCheckedAt >= 30000) refreshServerStatus();
    });
    window.addEventListener("offline", () => applyServerStatus("sibuk"));
    window.addEventListener("online", () => refreshServerStatus());
  }
  if (serverStatusTimer) {
    if (Date.now() - serverStatusCheckedAt >= 30000) refreshServerStatus();
    return;
  }
  refreshServerStatus();
  serverStatusTimer = setInterval(() => {
    if (document.visibilityState === "hidden") return;
    if (!document.querySelector("[data-server-status]")) return;
    refreshServerStatus();
  }, 30000);
}

/* Header & footer resmi EazZy UI (kelas .ez-header / .ez-footer) */
export function officialHeader({
  brandHref = "/",
  brandText = "EazZy Apps",
  brandLogo = "/assets/images/logo.svg?v=20270102c",
  nav = "",
  mobileNav = "",
  actions = "",
  active = "",
} = {}) {
  const navHtml = nav || "";
  const mobileHtml = mobileNav || "";
  return `<header class="ez-header" id="site-header">
    <div class="ez-header__inner">
      <a class="ez-header__brand" href="${esc(brandHref)}" aria-label="${esc(brandText)} — ${esc(t("Beranda"))}">
        <img src="${esc(brandLogo)}" alt="" width="36" height="36" class="ez-header__logo">
        <span class="ez-header__brand-text">${esc(brandText)}</span>
      </a>
      <div class="ez-header__right">
        <nav class="ez-header__nav" aria-label="${esc(t("Navigasi utama"))}">${navHtml}</nav>
        <div class="ez-header__actions">
          ${actions}
          ${serverStatusBadge()}
          ${themeButton()}
          ${langSwitch()}
          <button type="button" class="ez-header__icon-btn ez-header__menu-btn" data-ez-menu-toggle aria-label="${esc(t("Buka menu navigasi"))}" aria-expanded="false" aria-controls="mobile-menu">
            <span class="sr-only">${esc(t("Menu"))}</span>
            <i data-lucide="menu" class="ez-header__icon ez-icon-menu" aria-hidden="true"></i>
            <i data-lucide="x" class="ez-header__icon ez-icon-x" aria-hidden="true"></i>
          </button>
        </div>
      </div>
    </div>
    <div id="mobile-menu" class="ez-header__mobile" aria-hidden="true">
      <nav class="ez-header__mobile-nav" aria-label="${esc(t("Navigasi seluler"))}">${mobileHtml}</nav>
    </div>
  </header>`;
}

export function officialFooter({ compact = false } = {}) {
  return `<footer class="ez-footer">
    <div class="ez-footer__inner">
      <a href="/" class="ez-footer__brand">
        <img src="/assets/images/logo.svg?v=20270102c" alt="" width="28" height="28">
        <span>EazZy Apps</span>
      </a>
      ${compact ? "" : `<nav class="ez-footer__nav" aria-label="${esc(t("Navigasi footer"))}">
        <a href="/#fitur">${esc(t("Fitur"))}</a>
        <a href="/#cara-kerja">${esc(t("Cara Kerja"))}</a>
        <a href="/#peran">${esc(t("Peran"))}</a>
        <a href="/lacak">${esc(t("Lacak Pesanan"))}</a>
        <a href="/donasi">${esc(t("Donasi"))}</a>
        <a href="https://ui.eaz-zy.site" target="_blank" rel="noopener">EazZy UI</a>
      </nav>`}
      <p class="ez-footer__copyright">&copy; ${new Date().getFullYear()} EazZy Apps &bull; ${esc(t("Dibangun dengan EazZy UI"))}</p>
    </div>
  </footer>`;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function slugify(value, fallback = "produk") {
  const slug = String(value || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug || fallback;
}

function isFieldSkipped(el) {
  if (!el || el.disabled || el.readOnly) return true;
  if (el.matches("input[type=checkbox], input[type=file], input[type=hidden], input[type=submit], input[type=button], button")) return true;
  if (el.closest(".hidden")) return true;
  if (el.dataset.noValidate !== undefined) return true;
  return false;
}

function fieldLabel(el) {
  if (el.dataset.label) return el.dataset.label;
  const field = el.closest(".field");
  const labelText = field?.querySelector(".label")?.textContent?.trim();
  if (labelText) return labelText.replace(/\s*\*+\s*$/, "").trim();
  return el.getAttribute("aria-label") || el.getAttribute("placeholder") || el.getAttribute("name") || t("Formulir");
}

function fieldErrorBox(el) {
  const field = el.closest(".field");
  let box = null;
  if (field) {
    box = [...field.children].find((c) => c.classList?.contains("field-error")) || null;
    if (!box) {
      box = document.createElement("div");
      box.className = "field-error hidden";
      field.appendChild(box);
    }
  } else {
    box = el.nextElementSibling?.classList?.contains("field-error") ? el.nextElementSibling : null;
    if (!box) {
      box = document.createElement("div");
      box.className = "field-error hidden";
      el.insertAdjacentElement("afterend", box);
    }
  }
  return box;
}

export function setFieldError(el, message) {
  if (!el) return;
  const box = fieldErrorBox(el);
  const hasError = Boolean(message);
  el.classList.toggle("is-invalid", hasError);
  if (hasError) el.setAttribute("aria-invalid", "true");
  else el.removeAttribute("aria-invalid");
  box.textContent = hasError ? message : "";
  box.classList.toggle("hidden", !hasError);
}

export function validateField(el, { show = true } = {}) {
  if (!el) return true;
  if (isFieldSkipped(el)) {
    if (show) setFieldError(el, "");
    el.dataset.error = "";
    return true;
  }
  // Isian opsional tidak divalidasi (hanya field wajib yang dicek).
  if (!el.required) {
    if (show) setFieldError(el, "");
    el.dataset.error = "";
    return true;
  }
  const value = String(el.value ?? "").trim();
  const label = fieldLabel(el);
  let message = "";
  if (!value) {
    message = t("{field} wajib diisi", { field: label });
  } else if (el.type === "email" && !EMAIL_RE.test(value)) {
    message = t("Format email tidak valid");
  } else if (el.minLength > 0 && value.length < el.minLength) {
    message = t("{field} minimal {min} karakter", { field: label, min: el.minLength });
  } else if (el.maxLength > 0 && value.length > el.maxLength) {
    message = t("{field} maksimal {max} karakter", { field: label, max: el.maxLength });
  } else if (el.type === "number" || el.hasAttribute("data-rupiah")) {
    const num = el.hasAttribute("data-rupiah") ? parseRupiah(value) : Number(value);
    if (num === null || Number.isNaN(num)) message = t("{field} harus berupa angka", { field: label });
    else if (el.min !== "" && num < Number(el.min)) message = t("{field} minimal {min}", { field: label, min: el.min });
    else if (el.max !== "" && num > Number(el.max)) message = t("{field} maksimal {max}", { field: label, max: el.max });
  }
  if (!message && el.dataset.match) {
    const scope = el.form || document;
    const target = scope.querySelector(el.dataset.match);
    if (target && value !== String(target.value ?? "")) message = t("Konfirmasi kata sandi tidak cocok");
  }
  if (show) setFieldError(el, message);
  el.dataset.error = message;
  return !message;
}

export function validateForm(form, { notify = true } = {}) {
  if (!form) return true;
  const fields = [...form.querySelectorAll("input, select, textarea")].filter((el) => !isFieldSkipped(el));
  let firstInvalid = null;
  for (const el of fields) {
    el.dataset.touched = "1";
    if (!validateField(el) && !firstInvalid) firstInvalid = el;
  }
  // Validasi ulang field konfirmasi (data-match) setelah semua field dicek.
  for (const el of form.querySelectorAll("[data-match]")) {
    if (isFieldSkipped(el) || !el.required) continue;
    el.dataset.touched = "1";
    if (!validateField(el) && !firstInvalid) firstInvalid = el;
  }
  if (firstInvalid) {
    if (notify) toast(firstInvalid.dataset.error || t("Periksa kembali isian yang ditandai"), "error");
    firstInvalid.focus({ preventScroll: true });
    firstInvalid.scrollIntoView({ block: "center", behavior: "smooth" });
    return false;
  }
  return true;
}

function revalidateMatches(form, changed) {
  if (!form) return;
  form.querySelectorAll("[data-match]").forEach((el) => {
    if (el === changed || el.dataset.touched) validateField(el);
  });
}

function applyRupiahMask(el) {
  if (!el?.matches?.("[data-rupiah]")) return;
  const raw = String(el.value ?? "");
  const formatted = formatRupiahInput(raw);
  if (formatted === raw) return;
  const caret = typeof el.selectionStart === "number" ? el.selectionStart : raw.length;
  const digitsBefore = raw.slice(0, caret).replace(/[^\d]/g, "").length;
  el.value = formatted;
  if (document.activeElement === el && typeof el.setSelectionRange === "function") {
    let pos = 0;
    let count = 0;
    while (pos < formatted.length && count < digitsBefore) {
      if (/\d/.test(formatted[pos])) count += 1;
      pos += 1;
    }
    try { el.setSelectionRange(pos, pos); } catch {}
  }
}

let ezTipEl = null;
let ezTipHideTimer = null;

function ensureEzTip() {
  if (!ezTipEl || !ezTipEl.isConnected) {
    ezTipEl = document.createElement("div");
    ezTipEl.className = "ez-tip-pop";
    ezTipEl.id = "ez-tip-pop";
    ezTipEl.setAttribute("role", "tooltip");
    document.body.appendChild(ezTipEl);
  }
  return ezTipEl;
}

function positionEzTip(target) {
  const el = ensureEzTip();
  el.classList.add("is-open");
  const rect = target.getBoundingClientRect();
  const tipWidth = el.offsetWidth;
  const tipHeight = el.offsetHeight;
  let left = rect.left + rect.width / 2 - tipWidth / 2;
  left = Math.max(8, Math.min(left, window.innerWidth - tipWidth - 8));
  let top = rect.top - tipHeight - 8;
  if (top < 8) top = Math.min(window.innerHeight - tipHeight - 8, rect.bottom + 8);
  top = Math.max(8, top);
  el.style.left = `${Math.round(left)}px`;
  el.style.top = `${Math.round(top)}px`;
}

function showEzTip(target) {
  if (!target) return;
  const text = target.getAttribute("data-ez-tip");
  if (!text) return;
  clearTimeout(ezTipHideTimer);
  const el = ensureEzTip();
  el.textContent = text;
  positionEzTip(target);
}

function hideEzTip(delay = 0) {
  clearTimeout(ezTipHideTimer);
  const doHide = () => { if (ezTipEl) ezTipEl.classList.remove("is-open"); };
  if (delay > 0) ezTipHideTimer = setTimeout(doHide, delay);
  else doHide();
}

export function initGlobalEvents() {
  document.addEventListener("pointerover", (e) => {
    const target = e.target?.closest?.("[data-ez-tip]");
    if (target) showEzTip(target);
    else if (e.target?.closest?.(".ez-tip-pop")) clearTimeout(ezTipHideTimer);
    else hideEzTip(120);
  });
  document.addEventListener("pointerout", (e) => {
    const target = e.target?.closest?.("[data-ez-tip]");
    if (!target) return;
    const to = e.relatedTarget;
    if (to?.closest?.("[data-ez-tip]") || to?.closest?.(".ez-tip-pop")) return;
    hideEzTip(160);
  });
  document.addEventListener("focusin", (e) => {
    const target = e.target?.closest?.("[data-ez-tip]");
    if (target) showEzTip(target);
  });
  document.addEventListener("focusout", (e) => {
    if (e.target?.closest?.("[data-ez-tip]")) hideEzTip();
  });
  document.addEventListener("click", (e) => {
    const target = e.target?.closest?.("[data-ez-tip]");
    if (target) showEzTip(target);
    else if (!e.target?.closest?.(".ez-tip-pop")) hideEzTip();
  });
  window.addEventListener("scroll", () => hideEzTip(), true);
  window.addEventListener("resize", () => hideEzTip(), { passive: true });
  document.addEventListener("input", (e) => {
    const el = e.target;
    if (!el || !el.matches || !el.matches("input, select, textarea")) return;
    if (isFieldSkipped(el)) return;
    applyRupiahMask(el);
    el.dataset.touched = "1";
    validateField(el);
    revalidateMatches(el.form, el);
  });
  document.addEventListener("change", (e) => {
    const el = e.target;
    if (!el || !el.matches || !el.matches("input, select, textarea")) return;
    if (isFieldSkipped(el)) return;
    applyRupiahMask(el);
    el.dataset.touched = "1";
    validateField(el);
    revalidateMatches(el.form, el);
  });
  document.addEventListener("focusout", (e) => {
    const el = e.target;
    if (!el || !el.matches || !el.matches("input, select, textarea")) return;
    if (isFieldSkipped(el)) return;
    el.dataset.touched = "1";
    validateField(el);
  });
  document.addEventListener("submit", (e) => {
    const form = e.target;
    if (!(form instanceof HTMLFormElement)) return;
    form.noValidate = true;
    if (!validateForm(form)) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  }, true);
  document.addEventListener("invalid", (e) => {
    e.preventDefault();
    const el = e.target;
    if (!el) return;
    validateField(el);
  }, true);
  document.addEventListener("click", (e) => {
    const menuBtn = e.target.closest("[data-ez-menu-toggle]");
    if (menuBtn) {
      const header = menuBtn.closest(".ez-header");
      const panel = header?.querySelector(".ez-header__mobile");
      if (panel) {
        const open = panel.classList.toggle("is-open");
        menuBtn.classList.toggle("is-open", open);
        menuBtn.setAttribute("aria-expanded", open ? "true" : "false");
        panel.setAttribute("aria-hidden", open ? "false" : "true");
      }
      return;
    }
    if (e.target.closest(".ez-header__mobile a")) {
      const header = e.target.closest(".ez-header");
      header?.querySelector(".ez-header__mobile")?.classList.remove("is-open");
      const btn = header?.querySelector("[data-ez-menu-toggle]");
      btn?.classList.remove("is-open");
      btn?.setAttribute("aria-expanded", "false");
    }
    const themeBtn = e.target.closest("[data-theme-toggle]");
    if (themeBtn) {
      const nextTheme = toggleTheme();
      toast(nextTheme === "dark" ? "Tema gelap diaktifkan" : "Tema terang diaktifkan", "info", 2200);
      return;
    }
    const langBtn = e.target.closest("[data-lang]");
    if (langBtn) {
      const nextLang = langBtn.dataset.lang === "en" ? "en" : "id";
      if (nextLang === state.lang) return;
      setLang(nextLang);
      toast(state.lang === "en" ? "Language switched to English" : "Bahasa diubah ke Indonesia", "info", 2200);
      return;
    }
    const link = e.target.closest("a[href]");
    if (link) {
      const href = link.getAttribute("href");
      const target = link.getAttribute("target");
      const plainClick = !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && target !== "_blank";
      if (href && plainClick && href.startsWith("#")) {
        e.preventDefault();
        if (href.length > 1) {
          if (location.hash !== href) history.pushState({}, "", href);
          scrollToHash(href);
        }
        return;
      }
      if (
        href &&
        plainClick &&
        href.startsWith("/") &&
        !href.startsWith("//") &&
        !href.startsWith("/api/") &&
        !href.startsWith("/media/") &&
        !link.hasAttribute("download") &&
        link.dataset.native === undefined
      ) {
        e.preventDefault();
        // Navigasi ke anchor di halaman yang sama cukup scroll langsung tanpa render ulang.
        try {
          const url = new URL(href, location.origin);
          if (url.pathname === location.pathname && url.search === location.search && url.hash) {
            if (location.hash !== url.hash) history.pushState({}, "", href);
            scrollToHash(url.hash);
            return;
          }
        } catch {}
        navigate(href);
      }
    }
  });
}

const PN_TYPE = { info: "info", success: "success", error: "error", warning: "notice", notice: "notice" };
const PN_TITLE = { success: "Berhasil", error: "Kesalahan", info: "Informasi", warning: "Peringatan", notice: "Pemberitahuan" };

export function toast(message, type = "info", timeout = 4200) {
  if (!message) return;
  const ptype = PN_TYPE[type] || "info";
  const text = t(String(message));
  const title = t(PN_TITLE[type] || "Informasi");
  try {
    const fn = PNotify[ptype] || PNotify.info;
    fn.call(PNotify, { title, text, delay: timeout, hide: true, mouseReset: true });
    return;
  } catch (err) {
    // Fallback sederhana jika modul PNotify gagal dimuat.
    let container = document.querySelector(".toast-container");
    if (!container) {
      container = document.createElement("div");
      container.className = "toast-container";
      document.body.appendChild(container);
    }
    const el = document.createElement("div");
    el.className = `toast ${ptype}`;
    el.innerHTML = `${icon(type === "success" ? "check-circle-2" : type === "error" ? "alert-circle" : "info")}<div>${esc(text)}</div>`;
    container.appendChild(el);
    renderIcons(el);
    setTimeout(() => el.remove(), timeout);
  }
}

let activeModalClose = null;

export function closeModal() {
  if (activeModalClose) activeModalClose();
}

export function showModal({ title = "", body = "", footer = "", size = "", onMount = null }) {
  closeModal();
  const wrap = document.createElement("div");
  wrap.className = "modal-backdrop";
  wrap.innerHTML = `<div class="modal ${size}" role="dialog" aria-modal="true">
    <div class="modal-head"><h3>${esc(title)}</h3><button type="button" class="icon-btn" data-modal-close aria-label="${t("Tutup")}"><i data-lucide="x"></i></button></div>
    <div class="modal-body">${body}</div>
    ${footer ? `<div class="modal-foot">${footer}</div>` : ""}
  </div>`;
  const close = () => {
    wrap.querySelectorAll("select").forEach((sel) => destroyTomSelect(sel));
    wrap.remove();
    activeModalClose = null;
    document.removeEventListener("keydown", onKey);
    document.body.classList.remove("modal-open");
    document.documentElement.classList.remove("modal-open");
  };
  const onKey = (e) => { if (e.key === "Escape") close(); };
  activeModalClose = close;
  document.addEventListener("keydown", onKey);
  wrap.addEventListener("click", (e) => { if (e.target === wrap || e.target.closest("[data-modal-close]")) close(); });
  wrap.querySelectorAll("form").forEach((f) => { f.noValidate = true; });
  document.body.appendChild(wrap);
  document.body.classList.add("modal-open");
  document.documentElement.classList.add("modal-open");
  renderIcons(wrap);
  if (onMount) onMount(wrap.querySelector(".modal"), close);
  return close;
}

export function confirmDialog({ title = "Konfirmasi", message = "", confirmText = "Ya, lanjutkan", danger = false }) {
  return new Promise((resolve) => {
    let settled = false;
    const done = (val) => { if (!settled) { settled = true; resolve(val); } };
    const close = showModal({
      title,
      body: `<p class="muted" style="margin:0">${esc(message)}</p>`,
      footer: `<button type="button" class="btn btn-secondary" data-cancel>${esc(t("Batal"))}</button>
               <button type="button" class="btn ${danger ? "btn-danger" : "btn-primary"}" data-confirm>${esc(confirmText)}</button>`,
      onMount(modal, closeFn) {
        modal.querySelector("[data-cancel]").addEventListener("click", () => { done(false); closeFn(); });
        modal.querySelector("[data-confirm]").addEventListener("click", () => { done(true); closeFn(); });
        modal.parentElement.addEventListener("click", (e) => { if (e.target === modal.parentElement) done(false); });
      },
    });
    const origClose = close;
    // ensure backdrop close resolves false
    document.querySelector(".modal-backdrop:last-child")?.addEventListener("click", (e) => {
      if (e.target.classList.contains("modal-backdrop") && !settled) done(false);
    });
  });
}

export function spinnerPage() {
  return `<div class="page-loader"><div class="spinner"></div></div>`;
}

export function emptyState(title, desc = "", iconName = "inbox") {
  return `<div class="empty">${icon(iconName)}<h4>${esc(title)}</h4>${desc ? `<p class="small" style="margin:0">${esc(desc)}</p>` : ""}</div>`;
}

export function debounce(fn, wait = 250) {
  let timer;
  return (...args) => { clearTimeout(timer); timer = setTimeout(() => fn(...args), wait); };
}

export function qs(sel, root = document) { return root.querySelector(sel); }
export function qsa(sel, root = document) { return [...root.querySelectorAll(sel)]; }

export function setButtonLoading(btn, loading, text = "Memproses...") {
  if (!btn) return;
  if (loading) {
    btn.dataset.orig = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = `<span class="spinner" style="width:15px;height:15px;border-width:2px"></span> ${esc(t(text))}`;
  } else {
    btn.disabled = false;
    if (btn.dataset.orig) btn.innerHTML = btn.dataset.orig;
  }
}

export function cssVar(name, fallback = "") {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
}

/* ---------- Pagination UI (server-side page + limit) ---------- */

export function normalizePageSizes(meta, sizes = [10, 20, 50, 100]) {
  const limit = Math.max(1, Number(meta?.limit || sizes[0] || 10));
  const set = new Set(sizes.map((n) => Number(n)).filter((n) => Number.isFinite(n) && n > 0));
  set.add(limit);
  return [...set].sort((a, b) => a - b);
}

export function pagerHtml(meta = {}, { pageSizes = [10, 20, 50, 100], label = "", compact = false } = {}) {
  const page = Math.max(1, Number(meta.page || 1));
  const limit = Math.max(1, Number(meta.limit || pageSizes[0] || 10));
  const total = Math.max(0, Number(meta.total || 0));
  const pages = Math.max(1, Number(meta.pages || Math.ceil(total / limit) || 1));
  const from = total ? (page - 1) * limit + 1 : 0;
  const to = Math.min(total, page * limit);
  const sizes = normalizePageSizes({ ...meta, limit }, pageSizes);
  const nums = [];
  if (pages <= 7) {
    for (let i = 1; i <= pages; i++) nums.push(i);
  } else {
    const start = Math.max(2, page - 1);
    const end = Math.min(pages - 1, page + 1);
    nums.push(1);
    if (start > 2) nums.push("...");
    for (let i = start; i <= end; i++) nums.push(i);
    if (end < pages - 1) nums.push("...");
    nums.push(pages);
  }
  const info = label
    ? t("Menampilkan {from}–{to} dari {total} {label}", { from, to, total, label })
    : t("Menampilkan {from}–{to} dari {total} data", { from, to, total });
  const navBtn = (target, text, aria, disabled = false, extra = "") => `<button type="button" class="pager-btn ${extra}" data-pager-page="${target}" aria-label="${esc(aria)}" ${disabled ? "disabled" : ""}>${text}</button>`;
  return `<div class="pager${compact ? " pager--compact" : ""}" data-pager>
    <div class="pager-info">${esc(info)}</div>
    <div class="pager-controls">
      <label class="pager-size">
        <span>${esc(t("Baris / halaman"))}</span>
        <select class="select pager-select" data-pager-size aria-label="${esc(t("Ukuran halaman"))}">
          ${sizes.map((n) => `<option value="${n}" ${n === limit ? "selected" : ""}>${n}</option>`).join("")}
        </select>
      </label>
      <div class="pager-nav" role="navigation" aria-label="${esc(t("Navigasi halaman"))}">
        ${navBtn(1, "«", t("Halaman pertama"), page <= 1)}
        ${navBtn(page - 1, "‹", t("Halaman sebelumnya"), page <= 1)}
        ${nums.map((n) => n === "..."
          ? `<span class="pager-ellipsis">…</span>`
          : `<button type="button" class="pager-btn ${n === page ? "is-active" : ""}" data-pager-page="${n}" aria-current="${n === page ? "page" : "false"}">${n}</button>`).join("")}
        ${navBtn(page + 1, "›", t("Halaman berikutnya"), page >= pages)}
        ${navBtn(pages, "»", t("Halaman terakhir"), page >= pages)}
      </div>
    </div>
  </div>`;
}

export function bindPager(scope, meta = {}, { onPage, onSize } = {}) {
  if (!scope) return;
  const root = scope.matches?.("[data-pager]") ? scope : scope.querySelector("[data-pager]");
  if (!root) return;
  const page = Math.max(1, Number(meta.page || 1));
  const pages = Math.max(1, Number(meta.pages || 1));
  root.querySelectorAll("[data-pager-page]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = Number(btn.dataset.pagerPage || 0);
      if (!target || target < 1 || target > pages || target === page) return;
      if (onPage) onPage(target);
    });
  });
  const sizeEl = root.querySelector("[data-pager-size]");
  if (sizeEl) {
    const handleSize = (raw) => {
      const nextLimit = Number(raw || meta.limit || 20);
      if (nextLimit > 0 && onSize) onSize(nextLimit);
    };
    enhanceTomSelect(sizeEl, {
      controlInput: null,
      onChange: handleSize,
    }).then((ts) => {
      if (!ts) sizeEl.addEventListener("change", () => handleSize(sizeEl.value));
    });
  }
}

export async function fetchAllPages(path, params = {}, { key = null, limit = 100, maxPages = 100 } = {}) {
  const listKey = key || null;
  const baseParams = { ...params };
  const items = [];
  let page = 1;
  let pages = 1;
  let guard = 0;
  while (page <= pages && guard < maxPages) {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(baseParams)) {
      if (v !== undefined && v !== null && v !== "") q.set(k, String(v));
    }
    q.set("page", String(page));
    q.set("limit", String(limit));
    const res = await api(`${path}?${q.toString()}`);
    const dataKey = listKey || Object.keys(res).find((k) => Array.isArray(res[k]));
    const chunk = dataKey ? (res[dataKey] || []) : [];
    items.push(...chunk);
    pages = Math.max(1, Number(res.meta?.pages || 1));
    page += 1;
    guard += 1;
  }
  return items;
}

/* ---------- Vendor EazZy UI (lazy-load, cache, cleanup) ---------- */

const VENDOR_DEFS = {
  imagesloaded: { js: ["/assets/vendor/imagesloaded/imagesloaded.pkgd.min.js?v=20270102c"], global: "imagesLoaded" },
  masonry: { js: ["/assets/vendor/masonry/masonry.pkgd.min.js?v=20270102c"], global: "Masonry" },
  splide: { js: ["/assets/vendor/splide/splide.min.js?v=20270102c"], global: "Splide" },
  pickr: { js: ["/assets/vendor/pickr/pickr.min.js?v=20270102c"], global: "Pickr" },
  flatpickr: { js: ["/assets/vendor/flatpickr/flatpickr.min.js?v=20270102c"], global: "flatpickr" },
  luxon: { js: ["/assets/vendor/luxon/luxon.min.js?v=20270102c"], global: "luxon" },
  apexcharts: { js: ["/assets/vendor/apexcharts/apexcharts.min.js?v=20270102c"], global: "ApexCharts" },
  qrcode: { js: ["/assets/vendor/qrcode/qr-code-styling.js?v=20270102c"], global: "QRCodeStyling" },
  tabulator: { js: ["/assets/vendor/tabulator/tabulator.min.js?v=20270102c"], global: "Tabulator" },
  tomselect: { css: ["/css/vendor-tom-select.css?v=20270102c"], js: ["/assets/vendor/tom/js/tom-select.complete.min.js?v=20270102c"], global: "TomSelect" },
  tinymce: { js: ["/assets/vendor/tinymce/tinymce.min.js?v=20270102c"], global: "tinymce" },
};

const vendorPromises = new Map();

function loadVendorStyle(href) {
  const existing = [...document.querySelectorAll('link[rel="stylesheet"]')]
    .find((link) => link.getAttribute("href") === href || link.href === new URL(href, location.href).href);
  if (existing) return Promise.resolve();
  return new Promise((resolve) => {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = href;
    link.dataset.vendorAsset = "1";
    link.onload = () => resolve();
    link.onerror = () => resolve();
    const appsLink = [...document.querySelectorAll('link[rel="stylesheet"]')]
      .find((l) => /\/css\/apps\.css(?:\?|$)/.test(l.getAttribute("href") || ""));
    if (appsLink && appsLink.parentNode) appsLink.parentNode.insertBefore(link, appsLink);
    else document.head.appendChild(link);
  });
}

function loadVendorScript(src) {
  const existing = [...document.scripts].find((sc) => sc.getAttribute("src") === src);
  if (existing) {
    if (existing.dataset.vendorLoaded === "1") return Promise.resolve();
    return new Promise((resolve, reject) => {
      existing.addEventListener("load", () => { existing.dataset.vendorLoaded = "1"; resolve(); }, { once: true });
      existing.addEventListener("error", () => reject(new Error("Gagal memuat " + src)), { once: true });
    });
  }
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = src;
    script.async = false;
    script.dataset.vendorAsset = "1";
    script.onload = () => { script.dataset.vendorLoaded = "1"; resolve(); };
    script.onerror = () => reject(new Error("Gagal memuat " + src));
    document.head.appendChild(script);
  });
}

export function ensureVendor(name) {
  const def = VENDOR_DEFS[name];
  if (!def) return Promise.reject(new Error("Vendor tidak dikenal: " + name));
  if (def.global && window[def.global]) return Promise.resolve(window[def.global]);
  if (vendorPromises.has(name)) return vendorPromises.get(name);
  const promise = (async () => {
    if (def.css) await Promise.all(def.css.map(loadVendorStyle));
    if (def.js) {
      for (const src of def.js) await loadVendorScript(src);
    }
    if (def.global && window[def.global]) return window[def.global];
    throw new Error("Vendor gagal dimuat: " + name);
  })();
  vendorPromises.set(name, promise);
  promise.catch(() => vendorPromises.delete(name));
  return promise;
}

/* ---------- Tabulator data tables (aset referensi ui.eaz-zy.site) ---------- */

export function centerTabulatorColumn(col) {
  return {
    ...col,
    vertAlign: col.vertAlign || "middle",
    hozAlign: "center",
    headerHozAlign: "center",
  };
}

export function responsiveToggleColumn() {
  return {
    title: "",
    field: "_ez_resp_toggle",
    cssClass: "ez-tab-collapse-cell",
    width: 38,
    minWidth: 38,
    resizable: false,
    headerSort: false,
    hozAlign: "center",
    headerHozAlign: "center",
    vertAlign: "middle",
    formatter: "responsiveCollapse",
    responsive: 0,
  };
}

function restoreTabulatorColumnWidths(table) {
  const cm = table?.columnManager;
  if (!cm) return;
  let changed = false;
  for (const c of cm.columnsByIndex || []) {
    if (!c._ezFitAdjusted) continue;
    c._ezFitAdjusted = false;
    try {
      if (c._ezFitOrigMin != null) { c.setMinWidth(c._ezFitOrigMin); c._ezFitOrigMin = null; }
      c._ezFitFloor = null;
      c.reinitializeWidth();
      changed = true;
    } catch {}
  }
  if (changed) { try { cm.rerenderColumns(true); } catch {} }
}

function setTabulatorColumnWidth(c, width, shrink = false) {
  if (!c) return;
  const w = Math.max(1, Math.round(width));
  try {
    if (shrink) {
      if (c._ezFitOrigMin == null) c._ezFitOrigMin = c.minWidth ?? 0;
      const floor = Math.max(40, Math.min(c._ezFitOrigMin || 48, w));
      c._ezFitFloor = floor;
      c.setMinWidth(Math.min(c.minWidth ?? floor, floor));
    } else if (c.minWidth != null && w < c.minWidth) {
      if (c._ezFitOrigMin == null) c._ezFitOrigMin = c.minWidth;
      c.setMinWidth(w);
    }
    c.setWidth(w);
    c._ezFitAdjusted = true;
  } catch {}
}

function fitTabulatorLockedColumns(table, host) {
  const holder = host?.querySelector(".tabulator-tableholder");
  const cm = table?.columnManager;
  if (!holder || !cm) return;
  const cols = cm.columnsByIndex || [];
  const isUtility = (c) => c.definition?.formatter === "responsiveCollapse"
    || c.definition?.field === "_ez_resp_toggle"
    || c.definition?.field === "_bulk"
    || /\bez-tab-bulk\b/.test(c.definition?.cssClass || "");
  const rl = table.modules?.responsiveLayout;
  const visible = cols.filter((c) => c.visible);
  const toggle = visible.find((c) => c.definition?.formatter === "responsiveCollapse");
  const fixed = visible.filter((c) => c !== toggle && isUtility(c));
  const flex = visible.filter((c) => c !== toggle && !fixed.includes(c));
  if (!flex.length) return;
  const avail = Math.floor(holder.clientWidth || host.clientWidth || 0);
  if (avail <= 0) return;
  const fixedW = (toggle ? toggle.getWidth() : 0) + fixed.reduce((n, c) => n + c.getWidth(), 0);
  const natural = flex.map((c) => Math.max(1, c.getWidth()));
  const totalNatural = natural.reduce((a, b) => a + b, 0) || 1;
  const total = fixedW + totalNatural;
  let applied = false;
  if (total > avail + 0.5) {
    const target = Math.max(120, avail - fixedW);
    const perCol = Math.max(1, Math.floor(target / flex.length));
    const floor = Math.min(84, perCol);
    const floors = natural.map((w) => Math.min(w, floor));
    const widths = natural.map((w, i) => Math.max(floors[i], Math.floor((w * target) / totalNatural)));
    let sum = widths.reduce((a, b) => a + b, 0);
    while (sum > target) {
      const order = widths.map((w, i) => i).sort((a, b) => widths[b] - widths[a]);
      let changed = false;
      for (const i of order) {
        if (sum <= target) break;
        const room = widths[i] - floors[i];
        if (room > 0) {
          const cut = Math.min(room, sum - target);
          widths[i] -= cut;
          sum -= cut;
          changed = true;
        }
      }
      if (!changed) break;
    }
    flex.forEach((c, i) => {
      if (widths[i] >= c.getWidth()) return;
      setTabulatorColumnWidth(c, widths[i], true);
      applied = true;
    });
  } else if (total < avail - 0.5) {
    const surplus = avail - total;
    const shares = flex.map((c, i) => Math.floor((surplus * natural[i]) / totalNatural));
    let used = shares.reduce((a, b) => a + b, 0);
    for (let i = 0; used < surplus; i = (i + 1) % flex.length) { shares[i] += 1; used += 1; }
    flex.forEach((c, i) => {
      if (shares[i] <= 0) return;
      setTabulatorColumnWidth(c, natural[i] + shares[i], false);
      applied = true;
    });
  } else {
    return;
  }
  if (!applied) return;
  try { cm.rerenderColumns(true); } catch {}
  const edge = visible[visible.length - 1] || flex[flex.length - 1];
  for (let pass = 0; pass < 2; pass++) {
    const holderRect = holder.getBoundingClientRect();
    const contentRight = holderRect.left + holder.clientWidth;
    const lastRect = edge.element.getBoundingClientRect();
    const delta = contentRight - lastRect.right;
    if (Math.abs(delta) < 0.75) break;
    const cur = edge.getWidth();
    const floor = edge._ezFitFloor || 48;
    const next = Math.max(floor, Math.round(cur + delta));
    if (next === cur) break;
    setTabulatorColumnWidth(edge, next, next < cur);
    try { cm.rerenderColumns(true); } catch {}
  }
}

function normalizeTabulatorRowHeights(table) {
  const rows = table?.rowManager?.rows || [];
  for (const row of rows) {
    if (!row?.element || !row.element.isConnected) continue;
    try { row.normalizeHeight(true); } catch {}
  }
}

/* Inline width placeholder Tabulator bisa tertinggal dari lebar tabel setelah resize
   (mis. wrapper 682px vs isi 1491px). Bersihkan agar CSS 100% yang mengatur. */
function syncTabulatorPlaceholder(host) {
  if (!host) return;
  for (const placeholder of host.querySelectorAll(".tabulator-placeholder")) {
    try { placeholder.style.removeProperty("width"); } catch {}
    const contents = placeholder.querySelector(".tabulator-placeholder-contents");
    if (!contents) continue;
    try {
      contents.style.removeProperty("width");
      contents.style.removeProperty("margin-left");
    } catch {}
  }
}

export function bindTabulatorResponsive(table, host) {
  if (!table || !host) return () => {};
  let timer = 0;
  let phTimer = 0;
  let forceNext = false;
  let lastWidth = -1;
  let lastHolderWidth = -1;
  let observedHolder = null;
  const holderEl = () => host.querySelector(".tabulator-tableholder");
  const run = (force = false) => {
    if (!host.isConnected) return;
    const holder = holderEl();
    const w = host.clientWidth;
    const hw = holder ? holder.clientWidth : 0;
    if (!force && w === lastWidth && hw === lastHolderWidth) return;
    restoreTabulatorColumnWidths(table);
    try { table.modules?.responsiveLayout?.update?.(); } catch {}
    fitTabulatorLockedColumns(table, host);
    normalizeTabulatorRowHeights(table);
    const after = holderEl();
    lastWidth = host.clientWidth;
    lastHolderWidth = after ? after.clientWidth : 0;
    if (ro && after && after !== observedHolder) {
      if (observedHolder) { try { ro.unobserve(observedHolder); } catch {} }
      observedHolder = after;
      try { ro.observe(after); } catch {}
    }
    syncTabulatorPlaceholder(host);
    if (phTimer) { try { clearTimeout(phTimer); } catch {} }
    phTimer = setTimeout(() => {
      phTimer = 0;
      if (host.isConnected) syncTabulatorPlaceholder(host);
    }, 0);
  };
  const schedule = (force = false) => {
    if (!host.isConnected) return;
    if (force) forceNext = true;
    const holder = holderEl();
    const hw = holder ? holder.clientWidth : 0;
    if (!forceNext && host.clientWidth === lastWidth && hw === lastHolderWidth) return;
    if (timer) return;
    timer = setTimeout(() => {
      timer = 0;
      const f = forceNext;
      forceNext = false;
      run(f);
    }, 16);
  };
  let ro = null;
  if (typeof ResizeObserver !== "undefined") {
    ro = new ResizeObserver(() => schedule(false));
    try { ro.observe(host); } catch {}
  }
  const onResize = () => schedule(true);
  const onData = () => schedule(true);
  const onLayout = () => schedule(true);
  window.addEventListener("resize", onResize, { passive: true });
  for (const ev of ["tableBuilt", "dataProcessed", "dataLoaded", "pageLoaded"]) {
    try { table.on(ev, onData); } catch {}
  }
  const bus = table.eventBus;
  if (bus && typeof bus.subscribe === "function") {
    try { bus.subscribe("layout-refreshed", onLayout); } catch {}
  }
  setTimeout(() => schedule(true), 0);
  const timers = [setTimeout(() => schedule(true), 180), setTimeout(() => schedule(true), 650)];
  const cleanup = () => {
    if (timer) { try { clearTimeout(timer); } catch {} timer = 0; }
    if (phTimer) { try { clearTimeout(phTimer); } catch {} phTimer = 0; }
    timers.forEach((id) => { try { clearTimeout(id); } catch {} });
    try { ro?.disconnect(); } catch {}
    window.removeEventListener("resize", onResize);
    for (const ev of ["tableBuilt", "dataProcessed", "dataLoaded", "pageLoaded"]) {
      try { table.off(ev, onData); } catch {}
    }
    if (bus && typeof bus.unsubscribe === "function") {
      try { bus.unsubscribe("layout-refreshed", onLayout); } catch {}
    }
  };
  return cleanup;
}
export async function enhanceTabulatorTable(host, {
  columns = [],
  data = [],
  options = {},
  fallback = "",
  onRender = null,
} = {}) {
  if (!host) return null;
  if (host._ezTabulatorResponsive) { try { host._ezTabulatorResponsive(); } catch {} host._ezTabulatorResponsive = null; }
  const prev = host._ezTabulator;
  if (prev) { try { prev.destroy(); } catch {} host._ezTabulator = null; }
  const token = (host._ezTabulatorToken || 0) + 1;
  host._ezTabulatorToken = token;
  if (fallback) host.innerHTML = fallback;
  try {
    const TabulatorCtor = await ensureVendor("tabulator");
    if (!host.isConnected || host._ezTabulatorToken !== token) return null;
    host.innerHTML = "";
    host.classList.add("ez-tabulator-host");
    const cols = (Array.isArray(columns) ? columns : []).map((c) => centerTabulatorColumn({ ...c }));
    if (!cols.some((c) => c.formatter === "responsiveCollapse")) cols.unshift(responsiveToggleColumn());
    const isUtilityCol = (c) => c.field === "_ez_resp_toggle" || c.field === "_bulk" || /\bez-tab-bulk\b/.test(c.cssClass || "");
    const dataCols = cols.filter((c) => !isUtilityCol(c));
    if (dataCols.length) {
      if (dataCols[0].responsive == null) dataCols[0].responsive = 0;
      const lastCol = dataCols[dataCols.length - 1];
      if (lastCol && lastCol.responsive == null) lastCol.responsive = 0;
    }
    const table = new TabulatorCtor(host, {
      data: Array.isArray(data) ? data : [],
      layout: "fitDataFill",
      responsiveLayout: "collapse",
      responsiveLayoutCollapseStartOpen: false,
      renderVertical: "basic",
      maxHeight: "min(62vh, 560px)",
      headerSort: false,
      movableColumns: false,
      ...options,
      columns: cols,
    });
    host._ezTabulator = table;
    const cleanupResp = bindTabulatorResponsive(table, host);
    host._ezTabulatorResponsive = cleanupResp;
    const run = () => {
      if (host._ezTabulator !== table) return;
      syncTabulatorPlaceholder(host);
      renderIcons(host);
      if (typeof onRender === "function") onRender(table, host);
    };
    table.on("tableBuilt", run);
    table.on("renderComplete", run);
    table.on("tableDestroyed", () => {
      try { cleanupResp(); } catch {}
      if (host._ezTabulatorResponsive === cleanupResp) host._ezTabulatorResponsive = null;
    });
    return table;
  } catch (err) {
    console.warn("[tabulator]", err);
    return null;
  }
}

/**
 * Ubah tabel HTML yang sudah ada menjadi Tabulator (aset referensi ui.eaz-zy.site)
 * dengan mempertahankan markup sel, atribut data-*, ID, kelas, dan tombol aksi.
 * Fallback tetap menampilkan tabel HTML sampai vendor Tabulator selesai dimuat.
 */
export async function enhanceHtmlTable(host, tableSource, { onRender = null, options = {} } = {}) {
  if (!host || !tableSource) return null;
  const tpl = document.createElement("template");
  tpl.innerHTML = String(tableSource).trim();
  const tableEl = tpl.content.querySelector("table");
  if (!tableEl) return null;
  const headCells = Array.from(tableEl.querySelectorAll("thead tr:first-child th, thead tr:first-child td"));
  const bodyRows = Array.from(tableEl.querySelectorAll("tbody tr"));
  if (!headCells.length || !bodyRows.length) return null;
  const rows = bodyRows.map((tr, idx) => {
    const cells = Array.from(tr.children).map((td) => td.innerHTML.trim());
    return { _row: idx, _cells: cells };
  });
  const isBulkCol = (i) => headCells[i]?.querySelector("[data-bulk-all]") != null;
  const isActionCol = (i) => bodyRows.some((tr) => tr.children[i]?.querySelector(".table-actions, .btn, button, a.btn"));
  const columns = headCells.map((th, i) => {
    const headerHtml = th.innerHTML.trim();
    const headerText = th.textContent.replace(/\s+/g, " ").trim();
    const bulk = isBulkCol(i);
    const action = isActionCol(i);
    return {
      title: headerText,
      field: `_c${i}`,
      headerSort: false,
      resizable: false,
      minWidth: bulk ? 44 : action ? 170 : 110,
      width: bulk ? 44 : undefined,
      widthGrow: bulk ? 0 : action ? 1.4 : 1,
      cssClass: action ? "ez-tab-cell ez-tab-actions" : bulk ? "ez-tab-cell ez-tab-bulk" : "ez-tab-cell",
      responsive: bulk ? 0 : undefined,
      titleFormatter: () => headerHtml,
      formatter: (cell) => cell.getRow().getData()._cells[i] || "",
    };
  });
  return enhanceTabulatorTable(host, {
    columns,
    data: rows,
    fallback: tableEl.outerHTML,
    onRender,
    options: { layout: "fitDataFill", ...options },
  });
}

/* ---------- Masonry + imagesLoaded ---------- */

function destroyMasonryInstance(container) {
  if (!container || !container._ezMasonry) return;
  const msnry = container._ezMasonry;
  container._ezMasonry = null;
  activeMasonry.delete(msnry);
  try { msnry.destroy(); } catch {}
}

export function destroyMasonry(container) {
  if (!container) return;
  container._ezMasonryToken = (container._ezMasonryToken || 0) + 1;
  destroyMasonryInstance(container);
  container.classList.remove("is-masonry", "masonry-ready");
  container.querySelectorAll(":scope > .grid-sizer, :scope > .gutter-sizer").forEach((el) => el.remove());
}

export async function enhanceMasonry(container, { itemSelector = ".product-card" } = {}) {
  if (!container) return null;
  const token = (container._ezMasonryToken || 0) + 1;
  container._ezMasonryToken = token;
  const items = [...container.querySelectorAll(itemSelector)];
  if (!items.length) {
    destroyMasonry(container);
    return null;
  }
  try {
    const [imagesLoadedFn, MasonryCtor] = await Promise.all([ensureVendor("imagesloaded"), ensureVendor("masonry")]);
    if (!container.isConnected || container._ezMasonryToken !== token) return null;
    destroyMasonryInstance(container);
    container.querySelectorAll(":scope > .grid-sizer, :scope > .gutter-sizer").forEach((el) => el.remove());
    container.classList.add("is-masonry");
    const sizer = document.createElement("div");
    sizer.className = "grid-sizer";
    sizer.setAttribute("aria-hidden", "true");
    const gutter = document.createElement("div");
    gutter.className = "gutter-sizer";
    gutter.setAttribute("aria-hidden", "true");
    container.append(gutter, sizer);
    return await new Promise((resolve) => {
      let settled = false;
      const finish = () => {
        if (container._ezMasonryToken !== token) { resolve(null); return; }
        if (settled) {
          if (container._ezMasonry && container.isConnected) {
            try { container._ezMasonry.layout(); } catch {}
          }
          return;
        }
        settled = true;
        if (!container.isConnected) { resolve(null); return; }
        destroyMasonryInstance(container);
        try {
          const msnry = new MasonryCtor(container, {
            itemSelector,
            columnWidth: ".grid-sizer",
            gutter: ".gutter-sizer",
            percentPosition: true,
            transitionDuration: "0.25s",
            resize: true,
          });
          container._ezMasonry = msnry;
          activeMasonry.add(msnry);
          container.classList.add("masonry-ready");
          msnry.layout();
          resolve(msnry);
        } catch (err) {
          console.warn("[masonry]", err);
          resolve(null);
        }
      };
      try { imagesLoadedFn(container, finish); } catch { finish(); }
      setTimeout(finish, 1200);
    });
  } catch (err) {
    container.classList.remove("is-masonry", "masonry-ready");
    container.querySelectorAll(":scope > .grid-sizer, :scope > .gutter-sizer").forEach((el) => el.remove());
    console.warn("[masonry]", err);
    return null;
  }
}

export function enhanceGridLayouts(scope) {
  if (!scope) return;
  const roots = scope.matches?.(".product-grid, .store-grid") ? [scope] : [];
  const grids = new Set([...roots, ...scope.querySelectorAll(".product-grid, .store-grid")]);
  grids.forEach((grid) => {
    if (grid.classList.contains("product-grid") && grid.querySelector(".product-card")) {
      enhanceMasonry(grid, { itemSelector: ".product-card" });
    } else if (grid.classList.contains("store-grid") && grid.querySelector(".store-card")) {
      enhanceMasonry(grid, { itemSelector: ".store-card" });
    }
  });
}

/* ---------- Tom Select ---------- */

const tomSelectInstances = new Set();
let tomSelectGlobalBound = false;

function bindTomSelectGlobalEvents() {
  if (tomSelectGlobalBound) return;
  tomSelectGlobalBound = true;
  const repositionOpen = (event) => {
    const target = event?.target;
    if (target && target.nodeType === 1 && target.closest?.(".ts-dropdown")) return;
    for (const ts of [...tomSelectInstances]) {
      if (!ts?.input?.isConnected) {
        try { ts?.destroy?.(); } catch {}
        tomSelectInstances.delete(ts);
        continue;
      }
      if (ts.isOpen) {
        try { ts.positionDropdown(); } catch {}
      }
    }
  };
  document.addEventListener("scroll", repositionOpen, true);
  window.addEventListener("resize", repositionOpen, true);
}

export async function enhanceTomSelect(select, options = {}) {
  if (!select) return null;
  if (select._tomSelect) return select._tomSelect;
  try {
    const TomSelect = await ensureVendor("tomselect");
    if (!select.isConnected) return null;
    if (select._tomSelect) return select._tomSelect;
    const { onChange, ...rest } = options || {};
    const config = {
      create: false,
      maxItems: 1,
      allowEmptyOption: true,
      maxOptions: 200,
      dropdownParent: "body",
      ...rest,
    };
    if (typeof onChange === "function") config.onChange = onChange;
    bindTomSelectGlobalEvents();
    const instance = new TomSelect(select, config);
    const baseRefreshOptions = instance.refreshOptions.bind(instance);
    instance.refreshOptions = function refreshOptionsKeepPosition(...args) {
      const result = baseRefreshOptions(...args);
      try { if (this.isOpen) this.positionDropdown(); } catch {}
      return result;
    };
    const basePositionDropdown = instance.positionDropdown.bind(instance);
    instance.positionDropdown = function positionDropdownWithinViewport() {
      basePositionDropdown();
      try {
        if (this.settings.dropdownParent !== "body") return;
        const dd = this.dropdown;
        const ctl = this.control;
        if (!dd || !ctl) return;
        const cr = ctl.getBoundingClientRect();
        const height = dd.offsetHeight || dd.getBoundingClientRect().height;
        const width = cr.width;
        const vh = window.innerHeight || document.documentElement.clientHeight;
        const vw = window.innerWidth || document.documentElement.clientWidth;
        const gap = 6;
        const mt = parseFloat(getComputedStyle(dd).marginTop) || 0;
        let inlineTop = cr.bottom + window.scrollY;
        const fitsBelow = cr.bottom + mt + height <= vh - 4;
        const spaceAbove = cr.top - gap;
        if (!fitsBelow && spaceAbove >= Math.min(height, 80)) {
          inlineTop = cr.top + window.scrollY - height - gap - mt;
        }
        let inlineLeft = cr.left + window.scrollX;
        if (inlineLeft + width > window.scrollX + vw - 4) {
          inlineLeft = Math.max(window.scrollX + 4, window.scrollX + vw - width - 4);
        }
        dd.style.top = `${Math.round(Math.max(0, inlineTop))}px`;
        dd.style.left = `${Math.round(inlineLeft)}px`;
      } catch {}
    };
    instance.on?.("dropdown_open", () => {
      requestAnimationFrame(() => {
        try { if (instance.isOpen) instance.positionDropdown(); } catch {}
      });
    });
    select._tomSelect = instance;
    tomSelectInstances.add(instance);
    return instance;
  } catch (err) {
    console.warn("[tom-select]", err);
    return null;
  }
}

export function setSelectValue(select, value) {
  if (!select) return;
  const next = String(value ?? "");
  if (select._tomSelect) {
    try { select._tomSelect.setValue(next, true); } catch { select.value = next; }
  } else {
    select.value = next;
  }
}

export function setSelectDisabled(select, disabled) {
  if (!select) return;
  const flag = Boolean(disabled);
  select.disabled = flag;
  if (select._tomSelect) {
    try { if (flag) select._tomSelect.disable(); else select._tomSelect.enable(); } catch {}
  }
}

export function setTomSelectOptions(select, options = [], { value, disabled } = {}) {
  if (!select) return;
  const list = (options || []).map((o) => ({
    value: String(o.value ?? ""),
    text: String(o.label ?? o.text ?? o.value ?? ""),
    disabled: Boolean(o.disabled),
  }));
  const optionsHtml = () => list.map((o) => `<option value="${esc(o.value)}" ${o.disabled ? "disabled" : ""}>${esc(o.text)}</option>`).join("");
  const ts = select._tomSelect;
  const targetValue = value !== undefined ? String(value ?? "") : String(select.value ?? "");
  if (ts) {
    try {
      ts.clear(true);
      ts.clearOptions(() => false);
      if (list.length) ts.addOptions(list);
      ts.refreshOptions(false);
    } catch {
      select.innerHTML = optionsHtml();
    }
  } else {
    select.innerHTML = optionsHtml();
  }
  if (disabled !== undefined) setSelectDisabled(select, disabled);
  if (value !== undefined) setSelectValue(select, value);
  // Bersihkan opsi DOM asli agar tidak menumpuk saat opsi dinamis diganti berulang.
  select.innerHTML = optionsHtml();
  select.value = list.some((o) => o.value === targetValue) ? targetValue : "";
}

export function destroyTomSelect(select) {
  if (!select || !select._tomSelect) return;
  const ts = select._tomSelect;
  tomSelectInstances.delete(ts);
  try { ts.destroy(); } catch {}
  select._tomSelect = null;
}

/* ---------- Search suggestions (type-ahead) ---------- */

let suggestUid = 0;

export function attachSearchSuggest(input, {
  fetcher,
  minChars = 2,
  delay = 260,
  limit = 8,
  emptyText = "Tidak ada saran",
  portal = false,
  onPick = null,
} = {}) {
  if (!input || typeof fetcher !== "function") return null;
  const parent = input.parentElement;
  let host;
  if (parent && (parent.classList.contains("search-box") || parent.classList.contains("ez-suggest-wrap"))) {
    host = parent;
    host.classList.add("ez-suggest-host");
  } else {
    host = document.createElement("div");
    host.className = "ez-suggest-wrap ez-suggest-host";
    const minW = input.style.minWidth || "";
    if (minW) host.style.minWidth = minW;
    if (input.style.flex) host.style.flex = input.style.flex;
    parent?.insertBefore(host, input);
    host.appendChild(input);
    input.style.width = "100%";
    input.style.minWidth = "0";
    input.style.flex = "1";
  }
  const listId = `ez-suggest-${++suggestUid}`;
  const panel = document.createElement("div");
  panel.className = "ez-suggest";
  panel.id = listId;
  panel.setAttribute("role", "listbox");
  panel.hidden = true;
  if (portal) panel.classList.add("ez-suggest--portal");
  (portal ? document.body : host).appendChild(panel);
  input.setAttribute("autocomplete", "off");
  input.setAttribute("aria-autocomplete", "list");
  input.setAttribute("aria-controls", listId);
  input.setAttribute("aria-expanded", "false");

  let items = [];
  let activeIndex = -1;
  let seq = 0;
  let timer = null;
  let controller = null;
  let justPicked = false;
  let disposed = false;

  const updatePortalPosition = () => {
    if (!portal || !input.isConnected) return;
    const rect = input.getBoundingClientRect();
    const width = Math.max(rect.width, 280);
    let left = rect.left;
    if (left + width > window.innerWidth - 8) left = Math.max(8, window.innerWidth - width - 8);
    panel.style.position = "fixed";
    panel.style.left = `${left}px`;
    panel.style.top = `${rect.bottom + 6}px`;
    panel.style.width = `${width}px`;
    panel.style.right = "auto";
    panel.style.maxHeight = `${Math.max(160, Math.min(window.innerHeight - rect.bottom - 16, 336))}px`;
  };
  const openPanel = () => {
    if (disposed || !input.isConnected) return;
    panel.hidden = false;
    if (portal) updatePortalPosition();
    input.setAttribute("aria-expanded", "true");
  };
  const closePanel = () => {
    panel.hidden = true;
    input.setAttribute("aria-expanded", "false");
  };
  const updateActive = () => {
    panel.querySelectorAll("[data-suggest-index]").forEach((el, idx) => {
      const on = idx === activeIndex;
      el.classList.toggle("is-active", on);
      el.setAttribute("aria-selected", on ? "true" : "false");
      if (on) {
        input.setAttribute("aria-activedescendant", el.id);
        try { el.scrollIntoView({ block: "nearest" }); } catch {}
      }
    });
    if (activeIndex < 0) input.removeAttribute("aria-activedescendant");
  };
  const renderItems = () => {
    if (!items.length) {
      panel.innerHTML = `<div class="ez-suggest-empty">${esc(t(emptyText))}</div>`;
      input.removeAttribute("aria-activedescendant");
      return;
    }
    panel.innerHTML = items.map((it, idx) => `<button type="button" class="ez-suggest-item${idx === activeIndex ? " is-active" : ""}" id="${listId}-opt-${idx}" role="option" data-suggest-index="${idx}" aria-selected="${idx === activeIndex ? "true" : "false"}">
      <span class="ez-suggest-dot" aria-hidden="true"></span>
      <span class="ez-suggest-text">
        <span class="ez-suggest-label">${esc(it.label || it.value || "")}</span>
        ${it.sublabel ? `<span class="ez-suggest-sub">${esc(it.sublabel)}</span>` : ""}
      </span>
    </button>`).join("");
  };
  const pick = (item) => {
    if (!item) return;
    const val = String(item.value ?? item.label ?? "");
    justPicked = true;
    input.value = val;
    closePanel();
    if (typeof onPick === "function") {
      try { onPick(item, input); } catch {}
    }
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
    input.focus({ preventScroll: true });
  };
  const runFetch = async (query, my) => {
    if (controller) { try { controller.abort(); } catch {} }
    controller = new AbortController();
    panel.innerHTML = `<div class="ez-suggest-loading"><span class="spinner" style="width:14px;height:14px;border-width:2px"></span> ${esc(t("Mencari saran..."))}</div>`;
    openPanel();
    try {
      const rows = await fetcher(query, controller.signal);
      if (disposed || my !== seq) return;
      items = (Array.isArray(rows) ? rows : []).filter(Boolean).slice(0, limit);
      activeIndex = items.length ? 0 : -1;
      renderItems();
      openPanel();
    } catch (err) {
      if (err?.name === "AbortError" || disposed || my !== seq) return;
      items = [];
      activeIndex = -1;
      panel.innerHTML = `<div class="ez-suggest-empty">${esc(t("Gagal memuat saran"))}</div>`;
      openPanel();
    }
  };
  const onInput = () => {
    if (justPicked) {
      justPicked = false;
      closePanel();
      return;
    }
    const q = input.value.trim();
    clearTimeout(timer);
    if (q.length < minChars) {
      seq++;
      if (controller) { try { controller.abort(); } catch {} }
      items = [];
      activeIndex = -1;
      closePanel();
      return;
    }
    timer = setTimeout(() => {
      const my = ++seq;
      runFetch(q, my);
    }, delay);
  };
  const onKeyDown = (e) => {
    if (panel.hidden) return;
    if (e.key === "ArrowDown") {
      if (!items.length) return;
      e.preventDefault();
      activeIndex = (activeIndex + 1) % items.length;
      updateActive();
    } else if (e.key === "ArrowUp") {
      if (!items.length) return;
      e.preventDefault();
      activeIndex = (activeIndex - 1 + items.length) % items.length;
      updateActive();
    } else if (e.key === "Enter") {
      if (activeIndex >= 0 && items[activeIndex]) {
        e.preventDefault();
        e.stopPropagation();
        pick(items[activeIndex]);
      }
    } else if (e.key === "Escape") {
      e.preventDefault();
      closePanel();
    } else if (e.key === "Tab") {
      closePanel();
    }
  };
  const onBlur = () => { setTimeout(closePanel, 120); };
  const onPanelMouseDown = (e) => { e.preventDefault(); };
  const onPanelClick = (e) => {
    const btn = e.target.closest?.("[data-suggest-index]");
    if (!btn) return;
    const idx = Number(btn.dataset.suggestIndex);
    if (Number.isFinite(idx) && items[idx]) pick(items[idx]);
  };
  const onDocPointerDown = (e) => {
    if (!host.contains(e.target) && !panel.contains(e.target)) closePanel();
  };
  const onViewportChange = () => { if (!panel.hidden) updatePortalPosition(); };
  input.addEventListener("input", onInput);
  input.addEventListener("keydown", onKeyDown);
  input.addEventListener("blur", onBlur);
  panel.addEventListener("mousedown", onPanelMouseDown);
  panel.addEventListener("click", onPanelClick);
  document.addEventListener("pointerdown", onDocPointerDown, true);
  if (portal) {
    window.addEventListener("resize", onViewportChange, { passive: true });
    window.addEventListener("scroll", onViewportChange, true);
  }

  let destroyed = false;
  const cleanup = () => {
    if (destroyed) return;
    destroyed = true;
    disposed = true;
    seq++;
    clearTimeout(timer);
    if (controller) { try { controller.abort(); } catch {} }
    input.removeEventListener("input", onInput);
    input.removeEventListener("keydown", onKeyDown);
    input.removeEventListener("blur", onBlur);
    panel.removeEventListener("mousedown", onPanelMouseDown);
    panel.removeEventListener("click", onPanelClick);
    document.removeEventListener("pointerdown", onDocPointerDown, true);
    if (portal) {
      window.removeEventListener("resize", onViewportChange);
      window.removeEventListener("scroll", onViewportChange, true);
    }
    panel.remove();
    input.setAttribute("aria-expanded", "false");
    input.removeAttribute("aria-controls");
    input.removeAttribute("aria-activedescendant");
  };
  captureCleanup(cleanup);
  return { close: closePanel, destroy: cleanup, refresh: () => { if (input.value.trim().length >= minChars) onInput(); } };
}

/* ---------- QR Code & share ---------- */

function qrStyleOptions(data, size) {
  return {
    width: size,
    height: size,
    type: "canvas",
    data: String(data || location.href),
    margin: 8,
    qrOptions: { errorCorrectionLevel: "M" },
    dotsOptions: { color: "#1d4ed8", type: "rounded" },
    backgroundOptions: { color: "#ffffff" },
    cornersSquareOptions: { color: "#1e3a8a", type: "extra-rounded" },
    cornersDotOptions: { color: "#1d4ed8", type: "dot" },
  };
}

export async function qrDataUrl(data, size = 320) {
  const QRCodeStyling = await ensureVendor("qrcode");
  const qr = new QRCodeStyling(qrStyleOptions(data, size));
  const blob = await qr.getRawData("png");
  return await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("QR gagal dibuat"));
    reader.readAsDataURL(blob);
  });
}

export async function renderQrCode(host, data, { size = 168, filename = "qrcode" } = {}) {
  if (!host || !host.isConnected) return null;
  try {
    const QRCodeStyling = await ensureVendor("qrcode");
    if (!host.isConnected) return null;
    const qr = new QRCodeStyling(qrStyleOptions(data, size));
    host.innerHTML = "";
    qr.append(host);
    return { qr, filename };
  } catch {
    if (host && host.isConnected) host.innerHTML = `<div class="small muted" style="padding:1rem">${esc(t("Gagal memuat QR Code"))}</div>`;
    return null;
  }
}

export function shareNetworks(url, text = "") {
  const target = String(url || location.href);
  const promo = String(text || "");
  const combined = promo ? `${promo} ${target}` : target;
  return [
    { key: "whatsapp", label: "WhatsApp", icon: "message-circle", href: `https://wa.me/?text=${encodeURIComponent(combined)}` },
    { key: "telegram", label: "Telegram", icon: "send", href: `https://t.me/share/url?url=${encodeURIComponent(target)}&text=${encodeURIComponent(promo)}` },
    { key: "facebook", label: "Facebook", icon: "facebook", href: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(target)}` },
    { key: "x", label: "X / Twitter", icon: "twitter", href: `https://twitter.com/intent/tweet?url=${encodeURIComponent(target)}&text=${encodeURIComponent(promo)}` },
  ];
}

export async function openShareModal({ title = "Bagikan", url, description = "", filename = "qrcode", text = "" }) {
  const targetUrl = String(url || location.href);
  const promoText = String(text || title);
  const networks = shareNetworks(targetUrl, promoText);
  const canNativeShare = typeof navigator !== "undefined" && typeof navigator.share === "function";
  showModal({
    title,
    body: `<div class="qr-share">
      <div id="qr-share-host" class="qr-share__canvas" role="img" aria-label="${esc(title)}"><div class="spinner" style="margin:1rem auto"></div></div>
      ${description ? `<p class="small muted" style="margin:0">${esc(description)}</p>` : ""}
      <code class="qr-share__url">${esc(targetUrl)}</code>
      <div class="share-actions" role="group" aria-label="${esc(t("Bagikan"))}">
        ${canNativeShare ? `<button type="button" class="btn btn-primary btn-sm" id="qr-native-share">${icon("share-2")} ${esc(t("Bagikan"))}</button>` : ""}
        ${networks.map((n) => `<a class="btn btn-secondary btn-sm" data-share-network="${esc(n.key)}" href="${esc(n.href)}" target="_blank" rel="noopener">${icon(n.icon)} ${esc(n.label)}</a>`).join("")}
      </div>
    </div>`,
    footer: `<button type="button" class="btn btn-secondary" id="qr-copy-link">${icon("copy")} ${esc(t("Salin Link"))}</button>
      <button type="button" class="btn btn-primary" id="qr-download" disabled>${icon("download")} ${esc(t("Unduh QR"))}</button>`,
    onMount(modal) {
      renderIcons(modal);
      const host = modal.querySelector("#qr-share-host");
      const copyBtn = modal.querySelector("#qr-copy-link");
      const dlBtn = modal.querySelector("#qr-download");
      const nativeBtn = modal.querySelector("#qr-native-share");
      copyBtn?.addEventListener("click", async () => {
        let ok = false;
        try {
          await navigator.clipboard.writeText(targetUrl);
          ok = true;
        } catch {
          const ta = document.createElement("textarea");
          ta.value = targetUrl;
          ta.style.position = "fixed";
          ta.style.opacity = "0";
          document.body.appendChild(ta);
          ta.select();
          try { ok = document.execCommand("copy"); } catch {}
          ta.remove();
        }
        toast(t(ok ? "Tautan disalin" : "Gagal menyalin"), ok ? "success" : "error");
      });
      nativeBtn?.addEventListener("click", async () => {
        try { await navigator.share({ title, text: promoText, url: targetUrl }); }
        catch (err) { if (err?.name !== "AbortError") toast(t("Gagal membagikan"), "error"); }
      });
      renderQrCode(host, targetUrl, { size: 232, filename }).then((result) => {
        if (!result || !dlBtn || !dlBtn.isConnected) return;
        dlBtn.disabled = false;
        dlBtn.addEventListener("click", () => {
          try { result.qr.download({ name: filename, extension: "png" }); }
          catch { toast(t("Gagal mengunduh QR"), "error"); }
        });
      });
    },
  });
}

export async function openQrModal(options = {}) {
  return openShareModal(options);
}

/* ---------- Rich text sanitizer (TinyMCE aman) ---------- */

const RICH_ALLOWED_TAGS = new Set(["P", "BR", "STRONG", "B", "EM", "I", "U", "UL", "OL", "LI", "A", "H2", "H3", "H4", "BLOCKQUOTE", "SPAN", "DIV"]);

export function sanitizeRichHtml(input) {
  const raw = String(input ?? "");
  if (!raw.trim()) return "";
  if (!/<[a-z][\s\S]*>/i.test(raw)) return esc(raw).replace(/\r?\n/g, "<br>");
  const doc = new DOMParser().parseFromString(`<div>${raw}</div>`, "text/html");
  const root = doc.body.firstElementChild;
  if (!root) return "";
  const clean = (parent) => {
    [...parent.childNodes].forEach((child) => {
      if (child.nodeType === Node.TEXT_NODE) return;
      if (child.nodeType !== Node.ELEMENT_NODE) { child.remove(); return; }
      const tag = child.tagName;
      if (!RICH_ALLOWED_TAGS.has(tag)) {
        const frag = doc.createDocumentFragment();
        while (child.firstChild) frag.appendChild(child.firstChild);
        child.replaceWith(frag);
        clean(parent);
        return;
      }
      [...child.attributes].forEach((attr) => {
        const name = attr.name.toLowerCase();
        if (tag === "A" && name === "href") {
          const href = attr.value.trim();
          if (/^(https?:|mailto:)/i.test(href)) {
            child.setAttribute("href", href);
            child.setAttribute("target", "_blank");
            child.setAttribute("rel", "noopener noreferrer");
          } else {
            child.removeAttribute("href");
          }
        } else {
          child.removeAttribute(attr.name);
        }
      });
      clean(child);
    });
  };
  clean(root);
  return root.innerHTML;
}

export function statusBadge(status, order = null) {
  const cls = { pending: "warning", confirmed: "info", processing: "info", shipped: "primary", completed: "success", cancelled: "danger" }[status] || "neutral";
  return `<span class="badge badge-${cls}">${esc(orderStatusLabel(status, order))}</span>`;
}

export function paymentBadge(status) {
  const cls = status === "paid" ? "success" : status === "refunded" ? "neutral" : "warning";
  return `<span class="badge badge-${cls}">${esc(paymentLabel(status))}</span>`;
}


export function promoStatusLabel(status) {
  const map = {
    active: "Aktif",
    scheduled: "Terjadwal",
    outside_hours: "Di Luar Jam",
    expired: "Kedaluwarsa",
    exhausted: "Kuota Habis",
    inactive: "Nonaktif",
  };
  return t(map[status] || status);
}

export function promoStatusBadge(status) {
  const cls = {
    active: "success",
    scheduled: "info",
    outside_hours: "warning",
    expired: "danger",
    exhausted: "warning",
    inactive: "neutral",
  }[status] || "neutral";
  return `<span class="badge badge-${cls}">${esc(promoStatusLabel(status))}</span>`;
}

export function shipBadge(status) {
  const cls = status === "delivered" ? "success" : status === "returned" ? "danger" : status === "pending" ? "neutral" : "info";
  return `<span class="badge badge-${cls}">${esc(shipmentLabel(status))}</span>`;
}

export function storeUrl(slug) {
  return `${location.origin}/toko/${encodeURIComponent(slug)}`;
}

export const SEO_DEFAULTS = {
  title: "EazZy Apps — Toko Online & Manajemen Bisnis UMKM",
  description: "EazZy Apps membantu UMKM membuat toko online, mengelola produk, pesanan, stok, pegawai, dan laporan penjualan — gratis, cepat, dan mudah.",
  image: "/assets/images/og-home.png?v=20270102c",
  type: "website",
  robots: "",
};

function upsertMeta(attr, key, content) {
  if (!content) return;
  let el = document.head.querySelector(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
}

export function applySeoMeta(meta = {}) {
  const data = { ...SEO_DEFAULTS, ...meta };
  const title = data.title || SEO_DEFAULTS.title;
  const description = data.description || SEO_DEFAULTS.description;
  const url = data.url || `${location.origin}${location.pathname}`;
  const image = data.image && /^https?:\/\//i.test(data.image)
    ? data.image
    : `${location.origin}${String(data.image || SEO_DEFAULTS.image).startsWith("/") ? "" : "/"}${data.image || SEO_DEFAULTS.image}`;
  document.title = title;
  upsertMeta("name", "description", description);
  upsertMeta("property", "og:title", title);
  upsertMeta("property", "og:description", description);
  upsertMeta("property", "og:image", image);
  upsertMeta("property", "og:type", data.type || "website");
  upsertMeta("property", "og:url", url);
  upsertMeta("property", "og:site_name", "EazZy Apps");
  upsertMeta("name", "twitter:card", "summary_large_image");
  upsertMeta("name", "twitter:title", title);
  upsertMeta("name", "twitter:description", description);
  upsertMeta("name", "twitter:image", image);
  let canonical = document.head.querySelector('link[rel="canonical"]');
  if (!canonical) {
    canonical = document.createElement("link");
    canonical.setAttribute("rel", "canonical");
    document.head.appendChild(canonical);
  }
  canonical.setAttribute("href", url);
  let robots = document.head.querySelector('meta[name="robots"]');
  if (data.robots) {
    if (!robots) {
      robots = document.createElement("meta");
      robots.setAttribute("name", "robots");
      document.head.appendChild(robots);
    }
    robots.setAttribute("content", data.robots);
  } else if (robots) {
    robots.remove();
  }
  let ld = document.getElementById("ez-page-jsonld");
  if (data.jsonLd) {
    if (!ld) {
      ld = document.createElement("script");
      ld.type = "application/ld+json";
      ld.id = "ez-page-jsonld";
      document.head.appendChild(ld);
    }
    ld.textContent = JSON.stringify(data.jsonLd).replace(/</g, "\\u003c");
  } else if (ld) {
    ld.remove();
  }
}

export function resetSeoMeta() {
  applySeoMeta({});
}
