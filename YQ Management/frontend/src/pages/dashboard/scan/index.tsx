import { useRouter } from 'next/router';
import Head from 'next/head';
import AdminLayout from '../../../components/AdminLayout';
import { ScannerInterface } from '../../../components/ScannerInterface';

export default function ScanPage() {
  const router = useRouter();

  return (
    <AdminLayout
      pageTitle="Scan to check in"
      pageSubtitle="Scan customer QR codes to check-in or verify access"
    >
      <Head>
        <title>Scan to check in | Qmova</title>
      </Head>

      <div className="flex w-full flex-1 min-h-0 flex-col">
        <h1 className="sr-only">Scan to check in</h1>

        <div className="flex w-full flex-1 min-h-0">
          <ScannerInterface
            mode="page"
            onScanSuccess={(data) => {
              if (data?.valid) {
                if (data.tokenId) {
                  router.push(`/dashboard/service-desk?visitId=${data.tokenId}`);
                } else {
                  router.push('/dashboard/service-desk');
                }
              }
            }}
          />
        </div>
      </div>
    </AdminLayout>
  );
}
