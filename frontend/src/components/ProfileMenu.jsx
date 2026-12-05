import { useState } from "react";
import { useNavigate } from "react-router-dom";
import userIcon from "../assets/icon.png";
import "./ProfileMenu.css";

function ProfileMenu({ role = "Customer" }) {
  const navigate = useNavigate();
  const [showDropdown, setShowDropdown] = useState(false);

  const handleLogout = () => {
    localStorage.removeItem("userId");
    navigate("/login");
  };

  return (
    <div className="profile-icon profile-menu">
      <img
        src={userIcon}
        alt="icon"
        className="clickable-icon"
        onClick={() => setShowDropdown(!showDropdown)}
      />
      {showDropdown && (
        <div className="profile-dropdown">
          <div className="dropdown-role">{role}</div>
          <hr />
          <div className="dropdown-action" onClick={handleLogout}>
            Log out
          </div>
        </div>
      )}
    </div>
  );
}

export default ProfileMenu;