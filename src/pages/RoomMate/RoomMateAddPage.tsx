import styled from "styled-components";
import { useTranslation } from "react-i18next";
import RoundSquareButton from "../../components/button/RoundSquareButton.tsx";
import friends from "../../assets/roommate/Friends.svg";
import { useNavigate } from "react-router-dom";
import { useState } from "react";
import { RoommateMatchingRequest } from "@/types/roommates";
import { requestRoommateMatching } from "@/apis/roommate";
import { mixpanelTrack } from "@/utils/mixpanel";

export default function RoomMateAddPage() {
  const { t } = useTranslation("roommate");
  const navigate = useNavigate();
  const [isRegistering, setIsRegistering] = useState(false);
  const [studentId, setStudentId] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async () => {
    if (isLoading) return;
    if (!studentId.trim()) {
      alert(t("add.emptyStudentId"));
      return;
    }

    if (
      !window.confirm(t("addExtra.portalNotice"))
    ) {
      return;
    }

    const requestData: RoommateMatchingRequest = {
      receiverStudentNumber: studentId,
    };

    try {
      setIsLoading(true);
      const res = await requestRoommateMatching(requestData);
      console.log(res);
      mixpanelTrack.roommateDirectRequestSubmitted(true);
      alert(t("add.sentSuccess"));
      navigate("/roommate");
    } catch (error: unknown) {
      const status = (error as { response?: { status?: number } })?.response?.status;
      mixpanelTrack.roommateDirectRequestSubmitted(false, status);
      if (status === 404) {
        alert(t("add.userNotFound"));
      } else if (status === 409) {
        alert(t("add.alreadySent"));
      } else {
        alert(t("add.unknownError"));
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <RoomMateAddPageWrapper>
      <Wrapper>
        <TopArea>
          <img src={friends} />
          <div className="ment">
            {isRegistering
              ? t("addExtra.searchPrompt")
              : t("addExtra.introPrompt")}
          </div>
          {isRegistering && (
            <input
              type="text"
              className="student-input"
              placeholder={t("add.studentIdPlaceholder")}
              value={studentId}
              onChange={(e) => setStudentId(e.target.value)}
              disabled={isLoading}
            />
          )}
        </TopArea>
        <BottomArea>
          <RoundSquareButton
            btnName={
              isRegistering
                ? isLoading
                  ? t("addExtra.submitting")
                  : t("addExtra.sendRequestBtn")
                : t("addExtra.registerBtn")
            }
            onClick={
              isRegistering ? handleSubmit : () => setIsRegistering(true)
            }
            disabled={isRegistering && isLoading}
          />
          <a
            className="findbtn"
            onClick={() => {
              navigate("/roommate");
            }}
          >
            {t("addExtra.findRoommateLink")}
          </a>
        </BottomArea>
      </Wrapper>
    </RoomMateAddPageWrapper>
  );
}

const RoomMateAddPageWrapper = styled.div`
  padding: 90px 20px;

  display: flex;
  flex-direction: column;
  gap: 16px;
  box-sizing: border-box;

  width: 100%;
  height: 100%;

  overflow-y: auto;

  justify-content: center;
  align-items: center;
`;

const Wrapper = styled.div`
  width: fit-content;
  height: fit-content;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;

  gap: 50px;
`;

const TopArea = styled.div`
  width: 100%;
  height: fit-content;
  display: flex;
  flex-direction: column;
  gap: 16px;
  align-content: center;
  justify-content: center;
  align-items: center;

  .ment {
    text-align: center;
    width: 260px;

    font-style: normal;
    font-weight: 400;
    font-size: 16px;
    line-height: 19px;
    text-align: center;

    color: #000000;
    white-space: pre-line;
  }

  .student-input {
    width: 250px;
    padding: 10px;
    font-size: 14px;
    border: 1px solid #ccc;
    border-radius: 8px;
  }
`;

const BottomArea = styled.div`
  width: 100%;
  height: fit-content;
  display: flex;
  flex-direction: column;
  gap: 16px;
  align-content: center;
  justify-content: center;
  align-items: center;

  .findbtn {
    font-style: normal;
    font-weight: 400;
    font-size: 14px;
    line-height: 14px;
    text-align: center;
    text-decoration-line: underline;

    color: #0a84ff;
    cursor: pointer;
  }
`;
