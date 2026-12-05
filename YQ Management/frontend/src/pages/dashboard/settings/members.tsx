import React from "react";
import Head from "next/head";
import SettingsLayout from "../../../components/SettingsLayout";
import MembersSettings from "../../../components/settings/members";

export default function MembersSettingsPage() {
  return (
    <>
      <Head>
        <title>Members | Settings</title>
      </Head>

      <div className="flex flex-col gap-8 w-full mx-auto">
        <MembersSettings />
      </div>
    </>
  );
}

MembersSettingsPage.getLayout = function getLayout(page: React.ReactElement) {
  return (
    <SettingsLayout
      pageTitle="Members"
      pageSubtitle="Manage who can access your organisation and which branches they can see."
    >
      {page}
    </SettingsLayout>
  );
};
